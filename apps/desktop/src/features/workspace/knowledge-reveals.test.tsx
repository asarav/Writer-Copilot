import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type {
  DocumentContent,
  DocumentSummary,
  EntitySummary,
  WorkspaceSnapshot,
} from "@writer-copilot/contracts";
import { mockInvoke } from "@/lib/mock/mock-backend";
import { modShortcut } from "@/lib/shortcuts";
import { EntitiesDrawer } from "@/features/workspace/entities-drawer";
import { ReaderRevealsView } from "@/features/workspace/reader-reveals-view";
import type { SourceOpenHandler } from "@/features/workspace/source-target";

const DEMO_PATH = "~/Documents/Writer Copilot/The Cartographer's Daughter";
const CLAIM = "The harbour gate is watched at night.";

function makeClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
}

function renderDrawer(
  documents: DocumentSummary[],
  onOpenSource: SourceOpenHandler = () => undefined,
) {
  const queryClient = makeClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <EntitiesDrawer
        open
        onOpenChange={() => undefined}
        documents={documents}
        onOpenSource={onOpenSource}
      />
    </QueryClientProvider>,
  );
}

function renderReveals(
  documents: DocumentSummary[],
  onOpenSource: (...args: unknown[]) => void = () => undefined,
) {
  const queryClient = makeClient();
  const view = render(
    <QueryClientProvider client={queryClient}>
      <ReaderRevealsView documents={documents} onOpenSource={onOpenSource} />
    </QueryClientProvider>,
  );
  return { queryClient, ...view };
}

async function createCharacter(name = "Mara") {
  return (await mockInvoke("create_entity", {
    input: { name, kind: "character", description: null },
  })) as EntitySummary;
}

async function seedKnowledge(entityId: string, claim = CLAIM) {
  const structure = (await mockInvoke("get_narrative_structure")) as {
    defaultFrameId: string;
  };
  return mockInvoke("save_character_knowledge", {
    input: {
      knowledgeId: null,
      entityId,
      claim,
      stance: "knows",
      accuracy: "accurate",
      frameId: structure.defaultFrameId,
      timelineId: null,
      eventId: null,
      timeLabel: null,
      validFrom: null,
      validTo: null,
    },
  });
}

beforeEach(async () => {
  localStorage.clear();
  await mockInvoke("open_project", { path: DEMO_PATH });
});

describe("Character knowledge section", () => {
  it("writes with keyboard submit, shows conflicts, reviews, edits, supersedes, and archives", async () => {
    const user = userEvent.setup();
    const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
    await createCharacter();
    renderDrawer(workspace.documents);

    const entityRow = await screen.findByRole("button", { name: /^Mara/ });
    await user.click(entityRow);
    expect(await screen.findByText(/No knowledge records yet/)).toBeInTheDocument();
    const addKnowledge = screen.getByRole("button", { name: "Add knowledge" });

    await user.click(addKnowledge);
    let dialog = screen.getByRole("dialog", { name: "Add character knowledge." });
    const claimField = within(dialog).getByLabelText("Claim");
    expect(claimField).toHaveFocus();
    expect(within(dialog).getByText(`${modShortcut("Enter")} to save`)).toBeInTheDocument();
    const submit = within(dialog).getByRole("button", { name: "Add knowledge" });
    expect(submit).toBeDisabled();
    await user.type(claimField, CLAIM);
    await user.selectOptions(within(dialog).getByLabelText("Accuracy"), "accurate");
    expect(submit).toBeEnabled();
    await user.keyboard("{Control>}{Enter}{/Control}");

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(await screen.findByText(CLAIM, { exact: true })).toBeInTheDocument();
    expect(addKnowledge).toHaveFocus();
    expect(screen.getByText("No matching reader reveal.")).toBeInTheDocument();

    await user.click(addKnowledge);
    dialog = screen.getByRole("dialog", { name: "Add character knowledge." });
    await user.type(within(dialog).getByLabelText("Claim"), `  ${CLAIM}  `);
    await user.selectOptions(within(dialog).getByLabelText("Accuracy"), "inaccurate");
    await user.click(within(dialog).getByRole("button", { name: "Add knowledge" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());

    await waitFor(() => expect(screen.getAllByText(CLAIM, { exact: true })).toHaveLength(2));
    expect(screen.getAllByText("Conflict", { exact: true })).toHaveLength(2);
    const cards = screen
      .getAllByText(CLAIM, { exact: true })
      .map((node) => node.closest("li"))
      .filter((node): node is HTMLLIElement => node !== null);
    expect(cards).toHaveLength(2);
    const firstCard = cards[0]!;
    const secondCard = cards[1]!;

    expect(within(firstCard).getByText("Knows · Inaccurate · Unreviewed")).toBeInTheDocument();
    await user.click(
      within(firstCard).getByRole("button", {
        name: "Go to conflicting record: Knows · Inaccurate · Unreviewed",
      }),
    );
    await waitFor(() => expect(secondCard).toHaveFocus());

    await user.click(within(firstCard).getByRole("button", { name: "Confirm" }));
    await waitFor(() =>
      expect(within(firstCard).getByText("Confirmed", { exact: true })).toBeInTheDocument(),
    );
    expect(within(firstCard).getByText("Conflict", { exact: true })).toBeInTheDocument();
    await waitFor(() => expect(firstCard).toHaveFocus());

    await user.click(within(secondCard).getByRole("button", { name: "Reject" }));
    await waitFor(() =>
      expect(within(secondCard).getByText("Rejected", { exact: true })).toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(within(firstCard).queryByText("Conflict", { exact: true })).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(secondCard).toHaveFocus());

    await user.click(within(firstCard).getByRole("button", { name: "Edit" }));
    dialog = screen.getByRole("dialog", { name: "Edit knowledge record." });
    expect(within(dialog).getByLabelText("Claim")).toHaveFocus();
    await user.type(within(dialog).getByLabelText("Claim"), " The watch changes at dawn.");
    await user.keyboard("{Control>}{Enter}{/Control}");
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(await screen.findByText(`${CLAIM} The watch changes at dawn.`)).toBeInTheDocument();
    expect(await within(firstCard).findByText("Unreviewed", { exact: true })).toBeInTheDocument();
    expect(within(firstCard).getByRole("button", { name: "Edit" })).toHaveFocus();

    await user.click(within(firstCard).getByRole("button", { name: "Defer" }));
    await waitFor(() =>
      expect(within(firstCard).getByText("Deferred", { exact: true })).toBeInTheDocument(),
    );
    await waitFor(() => expect(firstCard).toHaveFocus());

    const updatedFirstCard = screen
      .getByText(`${CLAIM} The watch changes at dawn.`)
      .closest("li") as HTMLLIElement;
    const updatedSecondCard = screen
      .getAllByText(CLAIM, { exact: true })[0]!
      .closest("li") as HTMLLIElement;

    await user.click(within(updatedSecondCard).getByRole("button", { name: "Supersede" }));
    const supersedeDialog = screen.getByRole("dialog", {
      name: "Supersede this knowledge record?",
    });
    await user.click(within(supersedeDialog).getByRole("button", { name: "Supersede record" }));
    await waitFor(() => expect(supersedeDialog).not.toBeInTheDocument());
    expect(
      await within(updatedSecondCard).findByText("Superseded", { exact: true }),
    ).toBeInTheDocument();
    await waitFor(() => expect(updatedSecondCard).toHaveFocus());
    expect(within(updatedSecondCard).getByRole("button", { name: "Edit" })).toBeDisabled();
    expect(
      within(updatedSecondCard).queryByRole("button", { name: "Attach" }),
    ).not.toBeInTheDocument();
    expect(within(updatedSecondCard).getByText(/kept as history/i)).toBeInTheDocument();

    await user.click(within(updatedFirstCard).getByRole("button", { name: "Archive" }));
    let archiveDialog = screen.getByRole("dialog", { name: "Archive this knowledge record?" });
    await user.click(within(archiveDialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(archiveDialog).not.toBeInTheDocument());
    await waitFor(() =>
      expect(within(updatedFirstCard).getByRole("button", { name: "Edit" })).toHaveFocus(),
    );
    await user.click(within(updatedFirstCard).getByRole("button", { name: "Archive" }));
    archiveDialog = screen.getByRole("dialog", { name: "Archive this knowledge record?" });
    await user.click(within(archiveDialog).getByRole("button", { name: "Archive record" }));
    await waitFor(() => expect(archiveDialog).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.queryByText(`${CLAIM} The watch changes at dawn.`)).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(addKnowledge).toHaveFocus());

    const remainingCard = screen.getByText(CLAIM, { exact: true }).closest("li") as HTMLLIElement;
    await user.click(within(remainingCard).getByRole("button", { name: "Archive" }));
    archiveDialog = screen.getByRole("dialog", { name: "Archive this knowledge record?" });
    await user.click(within(archiveDialog).getByRole("button", { name: "Archive record" }));
    await waitFor(() => expect(archiveDialog).not.toBeInTheDocument());
    expect(await screen.findByText(/No knowledge records yet/)).toBeInTheDocument();
    await waitFor(() => expect(addKnowledge).toHaveFocus());
  });

  it("passes the full revision and character range when jumping to evidence", async () => {
    const user = userEvent.setup();
    const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
    const entity = await createCharacter("Nell");
    const bellClaim = "The bell rings at dusk.";
    await seedKnowledge(entity.id, bellClaim);
    const sourceDocument = workspace.documents[0]!;
    const content = (await mockInvoke("load_document", {
      documentId: sourceDocument.id,
    })) as DocumentContent;
    const onOpenSource = vi.fn();
    renderDrawer(workspace.documents, onOpenSource);

    await user.click(await screen.findByRole("button", { name: /^Nell/ }));
    const card = (await screen.findByText(bellClaim, { exact: true })).closest(
      "li",
    ) as HTMLLIElement;
    await user.click(within(card).getByRole("button", { name: "Attach" }));
    const evidenceDialog = screen.getByRole("dialog", { name: "Attach evidence." });
    await waitFor(() =>
      expect(within(evidenceDialog).getByLabelText("Committed block")).toHaveValue("0"),
    );
    expect(within(evidenceDialog).getByText("Revision 1 · block-0")).toBeInTheDocument();
    await user.click(within(evidenceDialog).getByRole("button", { name: "Attach evidence" }));
    await waitFor(() => expect(evidenceDialog).not.toBeInTheDocument());

    await user.click(
      await within(card).findByRole("button", { name: /Open source for The Salt Road/i }),
    );
    expect(onOpenSource).toHaveBeenCalledWith({
      documentId: sourceDocument.id,
      blockIndex: 0,
      excerpt: "The tide went out at dawn and did not come back.",
      revisionId: content.revisionId,
      charStart: null,
      charEnd: null,
    });
  });
});

describe("ReaderRevealsView", () => {
  it("adds, matches, filters, invalidates on revision, re-anchors explicitly, and archives", async () => {
    const user = userEvent.setup();
    const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
    const entity = await createCharacter();
    await seedKnowledge(entity.id);
    const bookId = workspace.books[0]!.id;
    const secondDocument = (await mockInvoke("create_document", {
      input: { bookId, parentId: null, kind: "chapter", title: "The Quiet Shore" },
    })) as DocumentSummary;
    const documents = [...workspace.documents, secondDocument];
    const onOpenSource = vi.fn();
    const { queryClient } = renderReveals(documents, onOpenSource);

    expect(
      await screen.findByText(
        /Matching character knowledge uses exact wording after lowercase and collapsed spaces/,
      ),
    ).toBeInTheDocument();
    const addReveal = screen.getByRole("button", { name: "Add reveal" });
    await user.click(addReveal);
    let dialog = screen.getByRole("dialog", { name: "Add a reader reveal." });
    const claimField = within(dialog).getByLabelText("Claim");
    expect(claimField).toHaveFocus();
    expect(within(dialog).getByText(`${modShortcut("Enter")} to save`)).toBeInTheDocument();
    await user.type(claimField, CLAIM);
    const addButton = within(dialog).getByRole("button", { name: "Add reveal" });
    expect(addButton).toBeDisabled();
    expect(within(dialog).getByText("No committed block selected")).toBeInTheDocument();
    const addBlockSelect = await waitFor(() => {
      const select = within(dialog).getByLabelText("Committed block");
      expect(within(select).getAllByRole("option").length).toBeGreaterThan(1);
      return select;
    });
    expect(addBlockSelect).toHaveValue("");
    await user.selectOptions(addBlockSelect, "0");
    expect(within(dialog).getByText(/Revision 1 · block-0/)).toBeInTheDocument();
    expect(addButton).toBeEnabled();
    await user.keyboard("{Control>}{Enter}{/Control}");

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(await screen.findByText(CLAIM, { exact: true })).toBeInTheDocument();
    await waitFor(() => expect(addReveal).toHaveFocus());
    expect(screen.getByText("Current anchor")).toBeInTheDocument();
    expect(
      screen.getByText(/The tide went out at dawn and did not come back\./),
    ).toBeInTheDocument();
    const matching = screen.getByRole("list", { name: "Matching knowledge" });
    expect(within(matching).getByText("Mara")).toBeInTheDocument();
    expect(within(matching).getByText(/Knows/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Open source for The Salt Road/i }));
    expect(onOpenSource).toHaveBeenCalledWith(
      expect.objectContaining({
        documentId: workspace.documents[0]!.id,
        blockIndex: 0,
        excerpt: "The tide went out at dawn and did not come back.",
        revisionId: expect.any(String),
        charStart: null,
        charEnd: null,
      }),
    );

    const filter = screen.getByLabelText("Document");
    await user.selectOptions(filter, secondDocument.id);
    expect(await screen.findByText("No reveals in this document.")).toBeInTheDocument();
    await user.selectOptions(filter, "all");
    expect(await screen.findByText(CLAIM, { exact: true })).toBeInTheDocument();

    const statusFilters = screen.getByRole("group", { name: "Filter reveals by status" });
    expect(within(statusFilters).getByRole("button", { name: "All · 1" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(statusFilters).getByRole("button", { name: "Current · 1" })).toBeEnabled();
    expect(within(statusFilters).getByRole("button", { name: "Stale · 0" })).toBeEnabled();
    await user.click(within(statusFilters).getByRole("button", { name: "No match · 0" }));
    expect(await screen.findByText("No reveals match this filter.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show all statuses" }));
    expect(await screen.findByText(CLAIM, { exact: true })).toBeInTheDocument();

    const sourceDocument = workspace.documents[0]!;
    const content = (await mockInvoke("load_document", {
      documentId: sourceDocument.id,
    })) as DocumentContent;
    await mockInvoke("commit_revision", {
      input: {
        documentId: sourceDocument.id,
        contentJson: JSON.stringify({
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "The harbour gate was lit at dusk." }],
            },
          ],
        }),
        baseRevisionId: content.revisionId,
        reason: "manual",
      },
    });
    await queryClient.invalidateQueries();

    expect(await screen.findByText("Stale anchor")).toBeInTheDocument();
    expect(
      screen.getAllByText(/The tide went out at dawn and did not come back\./).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText("Source jump unavailable")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Open source for The Salt Road/i }),
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByRole("group", { name: "Filter reveals by status" })).getByRole("button", {
        name: "Stale · 1",
      }),
    ).toBeInTheDocument();
    await user.click(
      within(screen.getByRole("group", { name: "Filter reveals by status" })).getByRole("button", {
        name: "Stale · 1",
      }),
    );
    expect(screen.getByText("Stale anchor")).toBeInTheDocument();
    await user.click(
      within(screen.getByRole("group", { name: "Filter reveals by status" })).getByRole("button", {
        name: "Current · 0",
      }),
    );
    expect(await screen.findByText("No reveals match this filter.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show all statuses" }));
    expect(await screen.findByText("Stale anchor")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Edit" }));
    dialog = screen.getByRole("dialog", { name: "Edit reader reveal." });
    expect(within(dialog).getByLabelText("Claim")).toHaveValue(CLAIM);
    const blockSelect = within(dialog).getByLabelText("Committed block");
    await waitFor(() =>
      expect(within(blockSelect).getAllByRole("option").length).toBeGreaterThan(1),
    );
    expect(blockSelect).toHaveValue("");
    expect(within(dialog).getByText(/This reveal is stale/)).toBeInTheDocument();
    const saveReveal = within(dialog).getByRole("button", { name: "Save reveal" });
    expect(saveReveal).toBeDisabled();
    await user.selectOptions(blockSelect, "0");
    expect(saveReveal).toBeEnabled();
    await user.keyboard("{Control>}{Enter}{/Control}");

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(await screen.findByText("Current anchor")).toBeInTheDocument();
    expect(screen.getByText(/The harbour gate was lit at dusk\./)).toBeInTheDocument();
    expect(
      screen.queryByText(/The tide went out at dawn and did not come back\./),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/revision 2/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Archive" }));
    const archiveDialog = screen.getByRole("dialog", { name: "Archive this reader reveal?" });
    await user.click(within(archiveDialog).getByRole("button", { name: "Archive reveal" }));
    await waitFor(() => expect(archiveDialog).not.toBeInTheDocument());
    expect(await screen.findByText("No reader reveals yet.")).toBeInTheDocument();
    await waitFor(() => expect(addReveal).toHaveFocus());
  });
});
