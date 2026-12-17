import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { DocumentSummary, ProjectSummary, WorkspaceSnapshot } from "@writer-copilot/contracts";
import { mockInvoke } from "@/lib/mock/mock-backend";
import { ProjectDialog, type View } from "@/features/workspace/project-dialog";

function renderDialog(
  project: ProjectSummary,
  documents: DocumentSummary[] = [],
  onMentionSource: (mention: unknown) => void = () => undefined,
  onReviewSource: (...args: unknown[]) => void = () => undefined,
  onContinuitySource: (...args: unknown[]) => void = () => undefined,
  onRevealSource: (...args: unknown[]) => void = () => undefined,
  onRulesSource: (...args: unknown[]) => void = () => undefined,
  onMeaningSource: (...args: unknown[]) => void = () => undefined,
  onCanonSource: (...args: unknown[]) => void = () => undefined,
  onCanonNavigate: (...args: unknown[]) => void = () => undefined,
  onOpenStoryEntity: (...args: unknown[]) => void = () => undefined,
  onOpenStoryScene: (...args: unknown[]) => void = () => undefined,
  onOpenStoryEvent: (...args: unknown[]) => void = () => undefined,
  onStoryMapSource: (...args: unknown[]) => void = () => undefined,
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  function Harness() {
    const [open, setOpen] = useState(true);
    const [view, setView] = useState<View>("project");
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Reopen project
        </button>
        <ProjectDialog
          open={open}
          onOpenChange={setOpen}
          project={project}
          onCloseProject={() => undefined}
          closing={false}
          documents={documents}
          onOpenChapter={() => undefined}
          onOpenSplitChapter={() => undefined}
          onMentionSource={onMentionSource}
          onReviewSource={onReviewSource}
          onRulesSource={onRulesSource}
          onMeaningSource={onMeaningSource}
          onCanonSource={onCanonSource}
          onCanonNavigate={onCanonNavigate}
          onContinuitySource={onContinuitySource}
          onRevealSource={onRevealSource}
          onOpenStoryEntity={onOpenStoryEntity}
          onOpenStoryScene={onOpenStoryScene}
          onOpenStoryEvent={onOpenStoryEvent}
          onStoryMapSource={onStoryMapSource}
          view={view}
          onViewChange={setView}
        />
      </>
    );
  }
  return render(
    <QueryClientProvider client={queryClient}>
      <Harness />
    </QueryClientProvider>,
  );
}

beforeEach(async () => {
  localStorage.clear();
  await mockInvoke("open_project", {
    path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
  });
});

describe("ProjectDialog tabs", () => {
  it("scrolls tabs into view and resets panel scroll when switching views", async () => {
    const user = userEvent.setup();
    const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
    const original = HTMLElement.prototype.scrollIntoView;
    const scrollIntoView = vi.fn();
    HTMLElement.prototype.scrollIntoView = scrollIntoView;
    try {
      renderDialog(workspace.project);
      await user.click(screen.getByRole("tab", { name: "Themes & tone" }));
      await waitFor(() => expect(scrollIntoView).toHaveBeenCalled());
      const meaningPanel = await screen.findByRole("tabpanel", { name: "Themes & tone" });
      const scroller = meaningPanel.parentElement!;
      scroller.scrollTop = 240;
      await user.click(screen.getByRole("tab", { name: "Review" }));
      await waitFor(() => expect(scroller.scrollTop).toBe(0));
      await user.click(screen.getByRole("button", { name: "Canon overview" }));
      expect(await screen.findByRole("heading", { name: "Canon overview" })).toBeInTheDocument();
    } finally {
      HTMLElement.prototype.scrollIntoView = original;
    }
  });

  it("links tabs to panels and moves with arrow, Home, and End keys", async () => {
    const user = userEvent.setup();
    const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
    renderDialog(workspace.project);

    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Overview",
      "Narrative structure",
      "World rules",
      "Themes & tone",
      "Research",
      "Visuals",
      "Reveals",
      "Style profile",
      "Mentions",
      "Review",
      "Continuity",
    ]);
    const projectTab = screen.getByRole("tab", { name: "Overview" });
    expect(projectTab).toHaveAttribute("aria-controls", "project-panel-project");
    expect(screen.getByRole("tabpanel", { name: "Overview" })).toHaveAttribute(
      "id",
      "project-panel-project",
    );

    projectTab.focus();
    await user.keyboard("{ArrowRight}");
    const narrativeTab = screen.getByRole("tab", { name: "Narrative structure" });
    expect(narrativeTab).toHaveFocus();
    expect(narrativeTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel", { name: "Narrative structure" })).toHaveAttribute(
      "id",
      "project-panel-narrative",
    );

    await user.keyboard("{ArrowRight}");
    const rulesTab = screen.getByRole("tab", { name: "World rules" });
    expect(rulesTab).toHaveFocus();
    expect(rulesTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel", { name: "World rules" })).toHaveAttribute(
      "id",
      "project-panel-rules",
    );
    expect(await screen.findByRole("heading", { name: "World rules" })).toBeInTheDocument();

    await user.keyboard("{ArrowRight}");
    const meaningTab = screen.getByRole("tab", { name: "Themes & tone" });
    expect(meaningTab).toHaveFocus();
    expect(meaningTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel", { name: "Themes & tone" })).toHaveAttribute(
      "id",
      "project-panel-meaning",
    );
    expect(await screen.findByRole("heading", { name: "Themes & tone" })).toBeInTheDocument();

    await user.keyboard("{ArrowRight}");
    const researchTab = screen.getByRole("tab", { name: "Research" });
    expect(researchTab).toHaveFocus();
    expect(researchTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel", { name: "Research" })).toHaveAttribute(
      "id",
      "project-panel-research",
    );
    expect(await screen.findByRole("heading", { name: "Research" })).toBeInTheDocument();

    await user.keyboard("{ArrowRight}");
    const visualsTab = screen.getByRole("tab", { name: "Visuals" });
    expect(visualsTab).toHaveFocus();
    expect(visualsTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel", { name: "Visuals" })).toHaveAttribute(
      "id",
      "project-panel-visuals",
    );
    expect(await screen.findByRole("heading", { name: "Visuals" })).toBeInTheDocument();

    await user.keyboard("{ArrowRight}");
    const revealsTab = screen.getByRole("tab", { name: "Reveals" });
    expect(revealsTab).toHaveFocus();
    expect(revealsTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel", { name: "Reveals" })).toHaveAttribute(
      "id",
      "project-panel-reveals",
    );
    expect(await screen.findByRole("heading", { name: "Reader reveals" })).toBeInTheDocument();

    await user.keyboard("{End}");
    const continuityTab = screen.getByRole("tab", { name: "Continuity" });
    expect(continuityTab).toHaveFocus();
    expect(continuityTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel", { name: "Continuity" })).toHaveAttribute(
      "id",
      "project-panel-continuity",
    );
    expect(screen.getByRole("heading", { name: "Continuity analysis" })).toBeInTheDocument();

    await user.keyboard("{Home}");
    expect(projectTab).toHaveFocus();
  });
});

describe("ProjectDialog editorial brief", () => {
  it("opens Review sections from the Overview brief", async () => {
    await mockInvoke("scan_editorial_signals");
    const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
    const user = userEvent.setup();
    renderDialog(workspace.project, workspace.documents);

    const openSignals = await screen.findByRole("button", { name: "Open signals" });
    await user.click(openSignals);
    expect(await screen.findByRole("heading", { name: "Editorial signals" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Review" })).toHaveAttribute("aria-selected", "true");
  });
});

describe("ProjectDialog review queue", () => {
  it("lists derived records, filters them, and opens a review dialog", async () => {
    const user = userEvent.setup();
    await mockInvoke("open_project", {
      path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
    });
    await mockInvoke("scan_entity_mentions");
    await mockInvoke("scan_scene_event_proposals");
    await mockInvoke("scan_dialogue_attributions");
    const direct = (await mockInvoke("list_review_queue", {
      input: {
        kinds: [],
        status: "needsReview",
        documentId: null,
        olderThanDays: null,
        limit: 50,
        offset: 0,
      },
    })) as { total: number };
    expect(direct.total).toBeGreaterThan(0);
    const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
    const onReviewSource = vi.fn();
    renderDialog(workspace.project, workspace.documents, () => undefined, onReviewSource);

    await user.click(screen.getByRole("tab", { name: "Review" }));
    expect(await screen.findByRole("heading", { name: "Review queue" })).toBeInTheDocument();
    expect((await screen.findAllByRole("button", { name: "Open source" })).length).toBeGreaterThan(
      0,
    );

    await user.click(screen.getByRole("button", { name: "Scene proposal" }));
    expect(
      (await screen.findAllByText("Scene proposal", { selector: ".eyebrow" })).length,
    ).toBeGreaterThan(0);

    const proposalArticle = screen
      .getAllByText("Scene proposal", { selector: ".eyebrow" })[0]
      ?.closest("article");
    expect(proposalArticle).toBeTruthy();
    const source = within(proposalArticle!).getByRole("button", { name: "Open source" });
    await user.click(source);
    expect(onReviewSource).toHaveBeenCalled();

    const review = screen.getAllByRole("button", { name: "Review" })[0];
    expect(review).toBeDefined();
    await user.click(review!);
    expect(await screen.findByRole("heading", { name: /Review this scene/i })).toBeInTheDocument();
    expect(screen.getAllByRole("dialog").length).toBeGreaterThan(0);
  });
});

describe("ProjectDialog style profile", () => {
  it("creates a profile, saves it, and shows it after reopen", async () => {
    const user = userEvent.setup();
    const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
    const first = renderDialog(workspace.project);

    await user.click(screen.getByRole("tab", { name: "Style profile" }));
    expect(await screen.findByText("No style profile yet")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Create style profile" }));

    await user.type(screen.getByLabelText("Audience"), "Adult");
    await user.type(screen.getByLabelText("Genres"), "Fantasy, Mystery");
    await user.selectOptions(screen.getByLabelText("Point of view"), "first");
    await user.selectOptions(screen.getByLabelText("Tense"), "present");
    await user.selectOptions(screen.getByLabelText("Narrative distance"), "intimate");
    await user.type(screen.getByLabelText("Voice notes"), "Dry and precise.");
    await user.type(screen.getByLabelText("Style preferences"), "Concrete verbs.");
    await user.type(screen.getByLabelText("Avoid list"), "Purple prose.");
    await user.type(screen.getByLabelText("Content boundaries"), "No on-page torture.");
    await user.click(screen.getByRole("button", { name: "Save profile" }));

    expect(await screen.findByText("Saved", { exact: true })).toBeInTheDocument();
    first.unmount();

    renderDialog(workspace.project);
    await user.click(screen.getByRole("tab", { name: "Style profile" }));
    expect(await screen.findByDisplayValue("Adult")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Fantasy, Mystery")).toBeInTheDocument();
    expect(screen.getByLabelText("Point of view")).toHaveValue("first");
    expect(screen.getByLabelText("Tense")).toHaveValue("present");
    expect(screen.getByLabelText("Narrative distance")).toHaveValue("intimate");
    expect(screen.getByDisplayValue("No on-page torture.")).toBeInTheDocument();
  });
});

describe("ProjectDialog mentions", () => {
  it("scans, reviews, filters, survives close, and requests the source", async () => {
    const user = userEvent.setup();
    const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
    await mockInvoke("create_entity", {
      input: { name: "Mara", kind: "character", description: null },
    });
    const onSource = vi.fn();
    renderDialog(workspace.project, workspace.documents, onSource);

    await user.click(screen.getByRole("tab", { name: "Mentions" }));
    await user.click(screen.getByRole("button", { name: "Scan project" }));
    expect(await screen.findByText(/2 mentions/)).toBeInTheDocument();
    expect(await screen.findAllByText("One possible entity")).not.toHaveLength(0);

    await user.click(screen.getAllByRole("button", { name: "Review" })[0]);
    const review = screen.getByRole("dialog", { name: /Review “Mara”/ });
    await user.click(within(review).getByRole("button", { name: "Confirm entity" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: /Review “Mara”/ })).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /^Confirmed/ }));
    expect(await screen.findByText(/1 mention/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Open source for Mara" }));
    expect(onSource).toHaveBeenCalledTimes(1);
    expect(onSource.mock.calls[0][0]).toMatchObject({
      surface: "Mara",
      documentId: workspace.documents[0].id,
    });

    await user.click(screen.getByRole("button", { name: "Keep writing" }));
    await user.click(screen.getByRole("button", { name: "Reopen project" }));
    const confirmedChip = await screen.findByRole("button", { name: /^Confirmed/ });
    expect(confirmedChip).toHaveAttribute("aria-pressed", "true");

    await user.click(screen.getByRole("button", { name: /^All/ }));
    await user.click(screen.getAllByRole("button", { name: "Review" })[0]);
    const secondReview = screen.getByRole("dialog", { name: /Review “Mara”/ });
    await user.click(within(secondReview).getByRole("button", { name: "Reject mention" }));
    expect(within(secondReview).getByRole("alert")).toHaveTextContent(/Rejection is final/);
    await user.click(within(secondReview).getByRole("button", { name: "Reject permanently" }));
    expect((await screen.findAllByText("Rejected")).length).toBeGreaterThan(0);
  });

  it("loads the next page of mentions", { timeout: 15_000 }, async () => {
    const user = userEvent.setup();
    const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
    await mockInvoke("create_entity", {
      input: { name: "Zephyr", kind: "character", description: null },
    });
    const documentId = workspace.documents[0].id;
    const revisions = (await mockInvoke("list_revisions", { documentId })) as Array<{
      id: string;
    }>;
    const content = JSON.stringify({
      type: "doc",
      content: Array.from({ length: 51 }, () => ({
        type: "paragraph",
        content: [{ type: "text", text: "Zephyr." }],
      })),
    });
    await mockInvoke("commit_revision", {
      input: {
        documentId,
        contentJson: content,
        baseRevisionId: revisions[0].id,
        reason: "manual",
      },
    });
    renderDialog(workspace.project, workspace.documents);

    await user.click(screen.getByRole("tab", { name: "Mentions" }));
    await user.click(screen.getByRole("button", { name: "Scan project" }));
    expect(await screen.findByText("52 mentions", {}, { timeout: 5_000 })).toBeInTheDocument();
    expect(screen.getAllByText("One possible entity")).toHaveLength(50);
    await user.click(screen.getByRole("button", { name: "Load more" }));
    await waitFor(() => {
      expect(screen.getAllByText("One possible entity")).toHaveLength(52);
    });
  });
});

describe("ProjectDialog narrative structure", () => {
  it("keeps the selected narrative section after closing and reopening", async () => {
    const user = userEvent.setup();
    const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
    renderDialog(workspace.project);

    await user.click(screen.getByRole("tab", { name: "Narrative structure" }));
    await user.click(await screen.findByRole("button", { name: "Timeline" }));
    expect(await screen.findByText(/Showing 2 of 2 items by story order/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Keep writing" }));
    await user.click(screen.getByRole("button", { name: "Reopen project" }));
    expect(await screen.findByRole("button", { name: "Timeline" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(await screen.findByText(/Showing 2 of 2 items by story order/)).toBeInTheDocument();
  });

  it("creates a nested frame, changes the default, and archives a frame", async () => {
    const user = userEvent.setup();
    const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
    renderDialog(workspace.project);

    await user.click(screen.getByRole("tab", { name: "Narrative structure" }));
    await user.click(await screen.findByRole("button", { name: "Frames & timelines" }));
    expect(await screen.findByText("Outer frame")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add root frame" }));
    let dialog = screen.getByRole("dialog", { name: "Add a frame." });
    await user.type(within(dialog).getByLabelText("Label"), "Mirror world");
    await user.click(within(dialog).getByRole("button", { name: "Add frame" }));
    expect(await screen.findByText("Mirror world")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add child frame to Mirror world" }));
    dialog = screen.getByRole("dialog", { name: "Add a frame." });
    await user.type(within(dialog).getByLabelText("Label"), "Other side");
    await user.selectOptions(within(dialog).getByLabelText("Kind"), "character");
    await user.click(within(dialog).getByRole("button", { name: "Add frame" }));
    expect(await screen.findByText("Other side")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Set Mirror world as default" }));
    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: "Set Mirror world as default" }),
      ).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Archive Other side" }));
    const confirmation = screen.getByRole("dialog", { name: "Archive this frame?" });
    await user.click(within(confirmation).getByRole("button", { name: "Archive" }));
    await waitFor(() => {
      expect(screen.queryByText("Other side")).not.toBeInTheDocument();
    });
  });

  it("creates a story timeline and a branch", async () => {
    const user = userEvent.setup();
    const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
    renderDialog(workspace.project);

    await user.click(screen.getByRole("tab", { name: "Narrative structure" }));
    await user.click(await screen.findByRole("button", { name: "Frames & timelines" }));
    await screen.findByText("No timelines yet. Add a story timeline to begin.");

    await user.click(screen.getByRole("button", { name: "Add story timeline" }));
    let dialog = screen.getByRole("dialog", { name: "Add a timeline." });
    await user.type(within(dialog).getByLabelText("Label"), "Main line");
    await user.click(within(dialog).getByRole("button", { name: "Add timeline" }));
    expect(await screen.findByText("Main line")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add branch under Main line" }));
    dialog = screen.getByRole("dialog", { name: "Add a timeline." });
    await user.type(within(dialog).getByLabelText("Label"), "What if");
    await user.click(within(dialog).getByRole("button", { name: "Add timeline" }));
    expect(await screen.findByText("What if")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add branch under What if" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Archive What if" }));
    const confirmation = screen.getByRole("dialog", { name: "Archive this timeline?" });
    await user.click(within(confirmation).getByRole("button", { name: "Archive" }));
    await waitFor(() => {
      expect(screen.queryByText("What if")).not.toBeInTheDocument();
    });
  });
});
