import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { DocumentSummary } from "@writer-copilot/contracts";
import { mockInvoke } from "@/lib/mock/mock-backend";
import { ScenesAndEventsDrawer } from "@/features/workspace/scenes-and-events-drawer";

function renderDrawer(documents: DocumentSummary[], onOpenSource = () => undefined) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ScenesAndEventsDrawer
        open
        onOpenChange={() => undefined}
        documents={documents}
        onOpenSource={onOpenSource}
      />
    </QueryClientProvider>,
  );
}

beforeEach(async () => {
  localStorage.clear();
  await mockInvoke("open_project", {
    path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
  });
});

describe("ScenesAndEventsDrawer", () => {
  it("creates a scene, adds an event with links, and locks a superseded scene", async () => {
    const user = userEvent.setup();
    await mockInvoke("create_entity", {
      input: { name: "Mara", kind: "character", description: null },
    });
    await mockInvoke("create_entity", {
      input: { name: "The harbour", kind: "location", description: null },
    });
    const workspace = (await mockInvoke("get_workspace")) as {
      documents: DocumentSummary[];
    };
    renderDrawer(workspace.documents);

    await user.click(await screen.findByRole("button", { name: "New scene" }));
    const sceneDialog = screen.getByRole("dialog", { name: "Mark a new scene." });
    await user.type(within(sceneDialog).getByLabelText("Title"), "The harbour at dusk");
    await user.selectOptions(within(sceneDialog).getByLabelText("Location"), "The harbour");
    await user.click(within(sceneDialog).getByRole("button", { name: "Add scene" }));

    expect(await screen.findByRole("heading", { name: "The harbour at dusk" })).toBeInTheDocument();
    expect(screen.queryByText(/Stale source anchor/)).not.toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Events" }));
    await user.click(await screen.findByRole("button", { name: "New event" }));
    const eventDialog = screen.getByRole("dialog", { name: "Enter a new event." });
    await user.type(within(eventDialog).getByLabelText("Title"), "The lamp is lit");
    await user.click(within(eventDialog).getByRole("checkbox", { name: "The harbour at dusk" }));
    await user.click(within(eventDialog).getByRole("checkbox", { name: "Mara" }));
    await user.click(within(eventDialog).getByRole("button", { name: "Add event" }));

    expect(await screen.findByRole("heading", { name: "The lamp is lit" })).toBeInTheDocument();
    expect(screen.getByText("Mara")).toBeInTheDocument();
    expect(screen.getByText("The harbour at dusk")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Scenes" }));
    const list = screen.getByRole("complementary", { name: "Scene list" });
    await user.click(within(list).getByRole("button", { name: /The harbour at dusk/ }));
    await user.click(await screen.findByRole("button", { name: "Supersede" }));
    const confirmation = screen.getByRole("dialog", { name: "Supersede this scene?" });
    await user.click(within(confirmation).getByRole("button", { name: "Supersede" }));

    expect(await screen.findByText("Superseded scenes are read-only.")).toBeInTheDocument();
  });

  it("scans dialogue, confirms a speaker, and jumps to the exact quote", async () => {
    const user = userEvent.setup();
    const onOpenSource = vi.fn();
    await mockInvoke("create_entity", {
      input: { name: "Nora", kind: "character", description: null },
    });
    await mockInvoke("create_entity", {
      input: { name: "Elin", kind: "character", description: null },
    });
    const workspace = (await mockInvoke("get_workspace")) as {
      documents: DocumentSummary[];
    };
    const document = workspace.documents[0]!;
    const revisions = (await mockInvoke("list_revisions", {
      documentId: document.id,
    })) as Array<{ id: string }>;
    const firstLine = "Nora said to Elin, “Wait.”";
    await mockInvoke("commit_revision", {
      input: {
        documentId: document.id,
        contentJson: JSON.stringify({
          type: "doc",
          content: [
            { type: "paragraph", content: [{ type: "text", text: firstLine }] },
            {
              type: "paragraph",
              content: [{ type: "text", text: "“Go,” Elin replied." }],
            },
          ],
        }),
        baseRevisionId: revisions[0]!.id,
        reason: "manual",
      },
    });
    renderDrawer(workspace.documents, onOpenSource);

    const dialogueTab = screen.getByRole("tab", { name: "Dialogue" });
    await user.click(dialogueTab);
    expect(dialogueTab).toHaveAttribute("aria-controls", "scenes-panel-dialogue");
    expect(screen.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", "scenes-tab-dialogue");
    expect(await screen.findByText("No dialogue in this view.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Scan dialogue" }));

    expect((await screen.findAllByText("Dialogue attribution")).length).toBeGreaterThan(0);
    await user.click(screen.getAllByRole("button", { name: "Open source" })[0]!);
    const chars = [...firstLine];
    const start = chars.indexOf("“");
    expect(onOpenSource).toHaveBeenCalledWith({
      documentId: document.id,
      blockIndex: 0,
      excerpt: expect.any(String),
      revisionId: expect.any(String),
      charStart: start,
      charEnd: start + [..."“Wait.”"].length,
      surface: "“Wait.”",
    });

    await user.click(screen.getAllByRole("button", { name: "Review" })[0]!);
    const review = screen.getByRole("dialog", { name: "Review this line of dialogue." });
    await user.click(within(review).getByRole("radio", { name: /Nora/ }));
    await user.selectOptions(within(review).getByLabelText(/Addressee/), "Elin");
    await user.type(within(review).getByLabelText(/Review note/), "Clear tag.");
    await user.click(within(review).getByRole("button", { name: "Confirm speaker" }));

    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Review this line of dialogue." }),
      ).not.toBeInTheDocument(),
    );
    expect(await screen.findByText("Nora → Elin")).toBeInTheDocument();
    expect(screen.getByText("Note: Clear tag.")).toBeInTheDocument();

    dialogueTab.focus();
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByRole("tab", { name: "Events" })).toHaveAttribute("aria-selected", "true");
  });

  it("scans, reviews, confirms, and rejects scene proposals", async () => {
    const user = userEvent.setup();
    const onOpenSource = vi.fn();
    const workspace = (await mockInvoke("get_workspace")) as {
      documents: DocumentSummary[];
    };
    renderDrawer(workspace.documents, onOpenSource);

    await user.click(screen.getByRole("tab", { name: "Proposals" }));
    expect(await screen.findByText("No proposals in this view.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Scan chapters" }));

    expect((await screen.findAllByText("Scene proposal")).length).toBeGreaterThan(0);
    await user.click(screen.getAllByRole("button", { name: "Open source" })[0]!);
    expect(onOpenSource).toHaveBeenCalledWith({
      documentId: expect.any(String),
      blockIndex: 0,
      excerpt: expect.any(String),
      revisionId: expect.any(String),
      charStart: null,
      charEnd: null,
      surface: null,
    });

    await user.click(screen.getAllByRole("button", { name: "Review" })[0]!);
    const review = screen.getByRole("dialog", { name: "Review this scene." });
    expect(within(review).getByText(/Whole chapter; no section marker/)).toBeInTheDocument();
    const title = within(review).getByLabelText("Title");
    await user.clear(title);
    await user.type(title, "A reviewed opening");
    await user.click(within(review).getByRole("button", { name: "Confirm and create" }));

    expect(await screen.findByRole("heading", { name: "A reviewed opening" })).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Proposals" }));
    await user.click(screen.getAllByRole("button", { name: "Review" })[0]!);
    const rejectReview = screen.getByRole("dialog", { name: "Review this scene." });
    await user.click(within(rejectReview).getByRole("button", { name: "Reject" }));
    expect(within(rejectReview).getByText("Reject permanently?")).toBeInTheDocument();
    await user.click(within(rejectReview).getByRole("button", { name: "Keep proposal" }));
    expect(within(rejectReview).queryByText("Reject permanently?")).not.toBeInTheDocument();
    await user.click(within(rejectReview).getByRole("button", { name: "Reject" }));
    await user.click(within(rejectReview).getByRole("button", { name: "Reject permanently" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Review this scene." })).not.toBeInTheDocument(),
    );
  });

  it("filters scenes and events with / and moves through event rows with arrow, Home, and End keys", async () => {
    const user = userEvent.setup();
    const structure = (await mockInvoke("get_narrative_structure")) as { defaultFrameId: string };
    for (const [index, title] of ["The storm breaks", "The quiet morning"].entries()) {
      await mockInvoke("create_event", {
        input: {
          title,
          summary: null,
          frameId: structure.defaultFrameId,
          timelineId: null,
          locationEntityId: null,
          timeLabel: null,
          validFrom: null,
          validTo: null,
          order: { storyOrder: 100 + index, revealOrder: null, manuscriptOrder: null },
        },
      });
    }
    const workspace = (await mockInvoke("get_workspace")) as { documents: DocumentSummary[] };
    renderDrawer(workspace.documents);

    const sceneFilter = await screen.findByLabelText("Filter scenes");
    await user.keyboard("/");
    expect(sceneFilter).toHaveFocus();

    await user.click(screen.getByRole("tab", { name: "Events" }));
    const eventFilter = await screen.findByLabelText("Filter events");
    await screen.findByRole("button", { name: /The storm breaks/ });
    await user.keyboard("/");
    expect(eventFilter).toHaveFocus();
    await user.type(eventFilter, "storm");
    expect(screen.getByRole("button", { name: /The storm breaks/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /The quiet morning/ })).not.toBeInTheDocument();
    await user.clear(eventFilter);

    const rows = Array.from(document.querySelectorAll<HTMLButtonElement>("button[data-event-row]"));
    const storm = screen.getByRole("button", { name: /The storm breaks/ });
    const quiet = screen.getByRole("button", { name: /The quiet morning/ });
    expect(rows.length).toBeGreaterThanOrEqual(3);
    storm.focus();
    await user.keyboard("{ArrowDown}");
    expect(quiet).toHaveFocus();
    await user.keyboard("{Home}");
    expect(rows[0]).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    expect(rows.at(-1)).toHaveFocus();
    await user.keyboard("{End}");
    expect(rows.at(-1)).toHaveFocus();
  });
});
