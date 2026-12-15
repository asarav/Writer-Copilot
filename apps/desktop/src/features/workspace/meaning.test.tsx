import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type {
  DocumentSummary,
  MeaningRecord,
  NarrativeEvent,
  Scene,
} from "@writer-copilot/contracts";
import { mockInvoke } from "@/lib/mock/mock-backend";
import { MeaningDialog } from "@/features/workspace/meaning-dialog";
import { MeaningView } from "@/features/workspace/meaning-view";

function renderMeaning(documents: DocumentSummary[], onOpenSource = vi.fn()) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const result = render(
    <QueryClientProvider client={client}>
      <MeaningView documents={documents} onOpenSource={onOpenSource} />
    </QueryClientProvider>,
  );
  return { ...result, onOpenSource };
}

beforeEach(async () => {
  localStorage.clear();
  await mockInvoke("open_project", {
    path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
  });
});

describe("MeaningView", () => {
  it("creates, filters, targets, reviews, edits, links evidence, supersedes, and archives meaning records", async () => {
    const user = userEvent.setup();
    const workspace = (await mockInvoke("get_workspace")) as { documents: DocumentSummary[] };
    const scenes = (await mockInvoke("list_scenes", { documentId: null })) as Scene[];
    const events = (await mockInvoke("list_events")) as NarrativeEvent[];
    const document = workspace.documents[0]!;
    const scene = scenes[0]!;
    const event = events[0]!;
    renderMeaning(workspace.documents);

    expect(await screen.findByText(/No meaning records yet/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Themes & tone" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add meaning" }));
    let dialog = screen.getByRole("dialog", { name: "Add a meaning record." });
    await waitFor(() => expect(within(dialog).getByLabelText("Title")).toHaveFocus());
    const submit = within(dialog).getByRole("button", { name: "Add meaning" });
    expect(submit).toBeDisabled();
    await user.type(within(dialog).getByLabelText("Title"), "Homecoming");
    await user.type(within(dialog).getByLabelText("Statement"), "Return changes what home means.");
    await user.selectOptions(within(dialog).getByLabelText("Kind"), "motif");
    await user.selectOptions(within(dialog).getByLabelText("Certainty"), "possible");
    await user.type(within(dialog).getByLabelText("Labels (optional)"), "identity, exile");
    await waitFor(() => expect(within(dialog).getByLabelText("Frame")).toBeEnabled());

    const targetFilter = within(dialog).getByLabelText("Link chapters, scenes, and events");
    await user.type(targetFilter, "no-such-target-zzz");
    expect(within(dialog).getByText("No active targets match this filter.")).toBeInTheDocument();
    await user.clear(targetFilter);

    await user.click(
      within(within(dialog).getByRole("group", { name: "Chapters" })).getByRole("button", {
        name: document.title,
      }),
    );
    await user.click(
      within(within(dialog).getByRole("group", { name: "Scenes" })).getByRole("button", {
        name: scene.title,
      }),
    );
    await user.click(
      within(within(dialog).getByRole("group", { name: "Events" })).getByRole("button", {
        name: event.title,
      }),
    );
    const selected = within(dialog).getByRole("list", { name: "Selected targets" });
    expect(within(selected).getByText(`Chapter · ${document.title}`)).toBeInTheDocument();
    expect(within(selected).getByText(`Scene · ${scene.title}`)).toBeInTheDocument();
    expect(within(selected).getByText(`Event · ${event.title}`)).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: `Remove target ${document.title}` }),
    ).toBeInTheDocument();

    await waitFor(() => expect(submit).toBeEnabled());
    await user.keyboard("{Control>}{Enter}{/Control}");
    await waitFor(() => expect(dialog).not.toBeInTheDocument());

    let card = await screen.findByRole("listitem", { name: "Meaning record: Homecoming" });
    expect(within(card).getByText("Motif", { exact: true })).toBeInTheDocument();
    expect(within(card).getByText("Possible", { exact: true })).toBeInTheDocument();
    expect(within(card).getByText("identity")).toBeInTheDocument();
    expect(within(card).getByText(`Chapter · ${document.title}`)).toBeInTheDocument();
    expect(within(card).getByText(`Scene · ${scene.title}`)).toBeInTheDocument();
    expect(within(card).getByText(`Event · ${event.title}`)).toBeInTheDocument();
    expect(within(card).getByText(/Author-entered · 3 targets/)).toBeInTheDocument();
    expect(within(card).getByText("Unreviewed")).toBeInTheDocument();

    const kindFilters = screen.getByRole("group", { name: "Filter meaning records by kind" });
    const statusFilters = screen.getByRole("group", {
      name: "Filter meaning records by review status",
    });
    expect(within(kindFilters).getByRole("button", { name: "All kinds · 1" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(kindFilters).getByRole("button", { name: "Motif · 1" })).toBeInTheDocument();
    expect(
      within(statusFilters).getByRole("button", { name: "Unreviewed · 1" }),
    ).toBeInTheDocument();
    await user.click(within(kindFilters).getByRole("button", { name: "Theme · 0" }));
    expect(await screen.findByText("No meaning records match these filters.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reset filters" }));
    card = await screen.findByRole("listitem", { name: "Meaning record: Homecoming" });

    await user.click(within(card).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(within(card).getByText("Confirmed")).toBeInTheDocument());
    expect(within(card).queryByRole("button", { name: "Confirm" })).not.toBeInTheDocument();

    await user.click(within(card).getByRole("button", { name: "Edit" }));
    dialog = screen.getByRole("dialog", { name: "Edit meaning record." });
    await waitFor(() => expect(within(dialog).getByLabelText("Title")).toHaveFocus());
    await user.clear(within(dialog).getByLabelText("Title"));
    await user.type(within(dialog).getByLabelText("Title"), "Discarded title");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await waitFor(() => expect(within(card).getByRole("button", { name: "Edit" })).toHaveFocus());
    expect(within(card).queryByText("Discarded title")).not.toBeInTheDocument();

    await user.click(within(card).getByRole("button", { name: "Edit" }));
    dialog = screen.getByRole("dialog", { name: "Edit meaning record." });
    await waitFor(() => expect(within(dialog).getByLabelText("Title")).toHaveFocus());
    await user.clear(within(dialog).getByLabelText("Title"));
    await user.type(within(dialog).getByLabelText("Title"), "Homecoming revised");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    card = await screen.findByRole("listitem", { name: "Meaning record: Homecoming revised" });
    expect(within(card).getByText("Unreviewed")).toBeInTheDocument();
    expect(within(card).getByText(`Scene · ${scene.title}`)).toBeInTheDocument();

    await user.click(within(card).getByRole("button", { name: "Attach" }));
    dialog = screen.getByRole("dialog", { name: "Attach evidence." });
    await user.click(await within(dialog).findByRole("button", { name: "Attach evidence" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(await within(card).findByText(/The tide went out at dawn/)).toBeInTheDocument();
    await user.click(
      within(card).getByRole("button", { name: `Remove evidence from ${document.title}` }),
    );
    await waitFor(() =>
      expect(within(card).queryByText(/The tide went out at dawn/)).not.toBeInTheDocument(),
    );

    await user.click(within(card).getByRole("button", { name: "Supersede" }));
    dialog = screen.getByRole("dialog", { name: "Supersede this meaning record?" });
    await user.click(within(dialog).getByRole("button", { name: "Supersede" }));
    await waitFor(() => expect(within(card).getByText("Superseded")).toBeInTheDocument());
    expect(within(card).getByText("Superseded meaning records are read-only.")).toBeInTheDocument();
    expect(within(card).queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(within(card).queryByRole("button", { name: "Archive" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add meaning" }));
    dialog = screen.getByRole("dialog", { name: "Add a meaning record." });
    await waitFor(() => expect(within(dialog).getByLabelText("Title")).toHaveFocus());
    await user.type(within(dialog).getByLabelText("Title"), "Temporary theme");
    await user.type(within(dialog).getByLabelText("Statement"), "Temporary statement.");
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: "Add meaning" })).toBeEnabled(),
    );
    await user.click(within(dialog).getByRole("button", { name: "Add meaning" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    const tempCard = await screen.findByRole("listitem", {
      name: "Meaning record: Temporary theme",
    });
    await user.click(within(tempCard).getByRole("button", { name: "Archive" }));
    dialog = screen.getByRole("dialog", { name: "Archive this meaning record?" });
    await user.click(within(dialog).getByRole("button", { name: "Archive" }));
    await waitFor(() => expect(screen.queryByText("Temporary theme")).not.toBeInTheDocument());
    expect(screen.getByText("Homecoming revised")).toBeInTheDocument();
  }, 30000);

  it("keeps a superseded meaning dialog read-only", async () => {
    const user = userEvent.setup();
    const workspace = (await mockInvoke("get_workspace")) as { documents: DocumentSummary[] };
    const record: MeaningRecord = {
      id: "superseded-record",
      kind: "theme",
      title: "Closed theme",
      statement: "A closed record.",
      labels: [],
      frameId: "frame",
      frameLabel: "Objective",
      timelineId: null,
      timelineLabel: null,
      validFrom: null,
      validTo: null,
      certainty: "certain",
      reviewStatus: "superseded",
      reviewNote: "",
      reviewedAt: null,
      archivedAt: null,
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
      targets: [],
      evidence: [],
    };
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const onClose = vi.fn();
    render(
      <QueryClientProvider client={client}>
        <MeaningDialog
          documents={workspace.documents}
          record={record}
          onClose={onClose}
          onSaved={() => undefined}
        />
      </QueryClientProvider>,
    );
    const dialog = screen.getByRole("dialog", { name: "Edit meaning record." });
    expect(
      within(dialog).getByText("Superseded meaning records are read-only."),
    ).toBeInTheDocument();
    expect(within(dialog).queryByLabelText("Title")).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalled();
  });
});
