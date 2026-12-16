import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider, type UseQueryResult } from "@tanstack/react-query";
import type { StoryMap, WorkspaceSnapshot } from "@writer-copilot/contracts";
import { mockInvoke } from "@/lib/mock/mock-backend";
import { STORY_GRAPH_IDS } from "@/lib/mock/story-graph";
import { ProjectDialog, type View } from "@/features/workspace/project-dialog";
import { StoryMapView } from "@/features/workspace/story-map-view";

function renderProject(
  overrides: {
    onOpenStoryEntity?: (entityId: string | null) => void;
    onOpenStoryScene?: (sceneId: string | null, documentId: string | null) => void;
    onOpenStoryEvent?: (eventId: string | null) => void;
    onStoryMapSource?: (target: unknown) => void;
  } = {},
) {
  return (async () => {
    const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    function Harness() {
      const [open, setOpen] = useState(true);
      const [view, setView] = useState<View>("project");
      return (
        <ProjectDialog
          open={open}
          onOpenChange={setOpen}
          project={workspace.project}
          onCloseProject={() => undefined}
          closing={false}
          documents={workspace.documents}
          onOpenChapter={() => undefined}
          onOpenSplitChapter={() => undefined}
          onMentionSource={() => undefined}
          onReviewSource={() => undefined}
          onRulesSource={() => undefined}
          onMeaningSource={() => undefined}
          onCanonSource={() => undefined}
          onCanonNavigate={() => undefined}
          onContinuitySource={() => undefined}
          onRevealSource={() => undefined}
          onOpenStoryEntity={overrides.onOpenStoryEntity ?? (() => undefined)}
          onOpenStoryScene={overrides.onOpenStoryScene ?? (() => undefined)}
          onOpenStoryEvent={overrides.onOpenStoryEvent ?? (() => undefined)}
          onStoryMapSource={overrides.onStoryMapSource ?? (() => undefined)}
          view={view}
          onViewChange={setView}
        />
      );
    }
    return render(
      <QueryClientProvider client={queryClient}>
        <Harness />
      </QueryClientProvider>,
    );
  })();
}

async function openStoryTab(user: ReturnType<typeof userEvent.setup>) {
  await renderProject();
  await user.click(screen.getByRole("tab", { name: "Narrative structure" }));
  const panel = await screen.findByRole("tabpanel", { name: "Narrative structure" });
  await within(panel).findByText(/Only saved relationships are drawn/);
  return panel;
}

beforeEach(async () => {
  localStorage.clear();
  await mockInvoke("open_project", {
    path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
  });
});

describe("Story map in Narrative structure", () => {
  it("shows the graph by default with count, filters, keyboard nodes, and inspector", async () => {
    const user = userEvent.setup();
    const onOpenEntity = vi.fn();
    await renderProject({ onOpenStoryEntity: onOpenEntity });
    await user.click(screen.getByRole("tab", { name: "Narrative structure" }));
    const panel = await screen.findByRole("tabpanel", { name: "Narrative structure" });

    expect(
      await within(panel).findByText(/Only saved relationships are drawn/),
    ).toBeInTheDocument();
    expect(
      within(panel).getByText("Showing 5 of 5 entities · 4 of 4 relationships"),
    ).toBeInTheDocument();
    const graph = within(panel).getByRole("group", { name: "Story graph" });
    expect(within(graph).getByRole("button", { name: /Ivo Marrow/ })).toBeInTheDocument();

    const search = within(panel).getByLabelText("Search graph");
    await user.type(search, "Saltmere");
    expect(
      within(panel).getByText("Showing 1 of 5 entities · 0 of 4 relationships"),
    ).toBeInTheDocument();
    expect(
      within(panel).getByText(/No saved relationships match these filters/),
    ).toBeInTheDocument();
    await user.click(within(panel).getByRole("button", { name: "Reset filters" }));
    await waitFor(() =>
      expect(
        within(panel).getByText("Showing 5 of 5 entities · 4 of 4 relationships"),
      ).toBeInTheDocument(),
    );

    const selects = within(panel).getAllByRole("combobox");
    await user.selectOptions(selects[0]!, "organization");
    await waitFor(() =>
      expect(
        within(panel).getByText("Showing 1 of 5 entities · 0 of 4 relationships"),
      ).toBeInTheDocument(),
    );
    await user.click(within(panel).getByRole("button", { name: "Reset filters" }));
    await user.selectOptions(selects[1]!, "authority");
    await waitFor(() =>
      expect(
        within(panel).getByText("Showing 5 of 5 entities · 1 of 4 relationships"),
      ).toBeInTheDocument(),
    );
    await user.click(within(panel).getByRole("button", { name: "Reset filters" }));

    const searchBox = within(panel).getByLabelText("Search graph");
    searchBox.blur();
    await user.keyboard("/");
    await waitFor(() => expect(searchBox).toHaveFocus());

    const nodeButtons = within(graph).getAllByRole("button");
    expect(nodeButtons).toHaveLength(5);
    expect(nodeButtons[0]).toHaveAttribute("tabindex", "0");
    expect(nodeButtons[1]).toHaveAttribute("tabindex", "-1");
    act(() => nodeButtons[0]!.focus());
    await user.keyboard("{ArrowRight}");
    expect(nodeButtons[1]).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(within(panel).getByRole("heading", { name: "Saltmere" })).toBeInTheDocument();
    await user.click(within(panel).getByRole("button", { name: "Open entity" }));
    expect(onOpenEntity).toHaveBeenCalledWith(STORY_GRAPH_IDS.harbour);

    const connection = within(panel).getByRole("button", {
      name: /built · Ivo Marrow → The Salt Boat/,
    });
    await user.click(connection);
    const inspector = within(panel).getByRole("complementary", { name: /built/ });
    expect(within(inspector).getByText(/Relationship · creator/)).toBeInTheDocument();
    expect(within(inspector).getByText("Objective")).toBeInTheDocument();
    expect(within(inspector).getByRole("button", { name: "Open Ivo Marrow" })).toBeInTheDocument();
  });

  it("switches to a relationship table fallback", async () => {
    const user = userEvent.setup();
    const panel = await openStoryTab(user);
    await user.click(within(panel).getByRole("button", { name: "Table view" }));
    const table = within(panel).getByRole("region", { name: "Relationships table" });
    expect(within(table).getByRole("columnheader", { name: "Relationship" })).toBeInTheDocument();
    expect(within(table).getByRole("columnheader", { name: "Frame" })).toBeInTheDocument();
    expect(within(table).getAllByRole("row")).toHaveLength(5);
    await user.click(within(panel).getByRole("button", { name: "Show graph" }));
    expect(within(panel).getByRole("group", { name: "Story graph" })).toBeInTheDocument();
  });

  it("shows timeline order, switches axes, tables, and opens scene records", async () => {
    const user = userEvent.setup();
    const onOpenScene = vi.fn();
    await renderProject({ onOpenStoryScene: onOpenScene });
    await user.click(screen.getByRole("tab", { name: "Narrative structure" }));
    const panel = await screen.findByRole("tabpanel", { name: "Narrative structure" });
    await user.click(within(panel).getByRole("button", { name: "Timeline" }));

    expect(
      await within(panel).findByText(/Showing 2 of 2 items by story order/),
    ).toBeInTheDocument();
    const orderedList = within(panel).getByRole("list", {
      name: "Ordered timeline by Story order",
    });
    expect(within(orderedList).getAllByRole("button")).toHaveLength(2);
    expect(within(orderedList).getByRole("button", { name: /The return/ })).toBeInTheDocument();
    expect(
      within(orderedList).getByRole("button", { name: /The boat returns/ }),
    ).toBeInTheDocument();

    await user.click(within(panel).getByRole("button", { name: "Reveal order" }));
    expect(
      await within(panel).findByText(/Showing 2 of 2 items by reveal order/),
    ).toBeInTheDocument();

    await user.selectOptions(within(panel).getByLabelText("Items"), "events");
    expect(within(panel).getByText("Showing 1 of 2 items by reveal order")).toBeInTheDocument();
    await user.type(within(panel).getByLabelText("Search timeline"), "nothing matches");
    expect(
      await within(panel).findByText("No scenes or events match these filters."),
    ).toBeInTheDocument();
    await user.click(within(panel).getByRole("button", { name: "Reset filters" }));
    expect(within(panel).getByText("Showing 2 of 2 items by reveal order")).toBeInTheDocument();

    await user.click(within(panel).getByRole("button", { name: "Table view" }));
    expect(within(panel).getByRole("region", { name: "Scenes table" })).toBeInTheDocument();
    expect(within(panel).getByRole("region", { name: "Events table" })).toBeInTheDocument();
    expect(
      within(panel).getAllByRole("columnheader", { name: "Reveal order" }).length,
    ).toBeGreaterThan(0);
    await user.click(within(panel).getByRole("button", { name: "Show timeline" }));

    await user.click(within(panel).getByRole("button", { name: /The return/ }));
    await user.click(within(panel).getByRole("button", { name: "Open scene" }));
    expect(onOpenScene).toHaveBeenCalledWith(expect.any(String), expect.any(String));
  });

  it("marks missing order under No order set and opens an event with evidence source", async () => {
    const user = userEvent.setup();
    const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
    const documentId = workspace.documents[0]!.id;
    const revisions = (await mockInvoke("list_revisions", {
      documentId,
    })) as Array<{ id: string }>;
    const structure = (await mockInvoke("get_narrative_structure")) as {
      defaultFrameId: string;
    };
    const event = (await mockInvoke("create_event", {
      input: {
        title: "Unplaced signal",
        summary: "A lantern with no order yet.",
        frameId: structure.defaultFrameId,
        timelineId: null,
        locationEntityId: null,
        timeLabel: null,
        validFrom: null,
        validTo: null,
        order: { storyOrder: null, revealOrder: null, manuscriptOrder: null },
      },
    })) as { id: string };
    await mockInvoke("link_event_evidence", {
      input: {
        eventId: event.id,
        documentId,
        revisionId: revisions[0]!.id,
        blockIndex: 0,
        charStart: null,
        charEnd: null,
      },
    });
    const onOpenSource = vi.fn();
    await renderProject({ onStoryMapSource: onOpenSource });
    await user.click(screen.getByRole("tab", { name: "Narrative structure" }));
    const panel = await screen.findByRole("tabpanel", { name: "Narrative structure" });
    await user.click(within(panel).getByRole("button", { name: "Timeline" }));
    expect(await within(panel).findByText("No order set · 1")).toBeInTheDocument();
    const unplaced = within(panel).getByRole("list", {
      name: /Unplaced timeline items without Story order/,
    });
    await user.click(within(unplaced).getByRole("button", { name: /Unplaced signal/ }));
    const openSource = within(panel).getByRole("button", { name: "Open source" });
    expect(openSource).toBeEnabled();
    await user.click(openSource);
    expect(onOpenSource).toHaveBeenCalledTimes(1);
  });

  it("points empty graph and timeline states to their record surfaces", async () => {
    const user = userEvent.setup();
    await mockInvoke("create_project", {
      input: { name: "Empty story map", parentDirectory: "~" },
    });
    const onOpenEntity = vi.fn();
    const onOpenScene = vi.fn();
    await renderProject({ onOpenStoryEntity: onOpenEntity, onOpenStoryScene: onOpenScene });
    await user.click(screen.getByRole("tab", { name: "Narrative structure" }));
    const panel = await screen.findByRole("tabpanel", { name: "Narrative structure" });
    expect(await within(panel).findByText("No story entities yet.")).toBeInTheDocument();
    await user.click(within(panel).getByRole("button", { name: "Open Entities" }));
    expect(onOpenEntity).toHaveBeenCalledWith(null);

    await user.click(within(panel).getByRole("button", { name: "Timeline" }));
    expect(await within(panel).findByText("No scenes or events yet.")).toBeInTheDocument();
    await user.click(within(panel).getByRole("button", { name: "Open scenes & events" }));
    expect(onOpenScene).toHaveBeenCalledWith(null, null);
  });

  it("preserves Frames & timelines management behind the switcher", async () => {
    const user = userEvent.setup();
    const panel = await openStoryTab(user);
    await user.click(within(panel).getByRole("button", { name: "Frames & timelines" }));
    expect(await within(panel).findByText("Outer frame")).toBeInTheDocument();
    expect(
      within(panel).getByText("No timelines yet. Add a story timeline to begin."),
    ).toBeInTheDocument();
    await user.click(within(panel).getByRole("button", { name: "Story graph" }));
    expect(await within(panel).findByRole("group", { name: "Story graph" })).toBeInTheDocument();
  });

  it("shows a story map error with a retry action", async () => {
    const user = userEvent.setup();
    const refetch = vi.fn();
    const query = {
      isPending: false,
      isError: true,
      error: new Error("offline"),
      refetch,
      data: undefined,
    } as unknown as UseQueryResult<StoryMap>;
    render(
      <StoryMapView
        section="graph"
        storyMap={query}
        onOpenEntity={() => undefined}
        onOpenScene={() => undefined}
        onOpenEvent={() => undefined}
        onOpenSource={() => undefined}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Could not load the story map. offline");
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});
