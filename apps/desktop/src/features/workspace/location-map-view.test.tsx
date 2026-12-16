import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider, type UseQueryResult } from "@tanstack/react-query";
import type { LocationMap, WorkspaceSnapshot } from "@writer-copilot/contracts";
import { mockInvoke } from "@/lib/mock/mock-backend";
import { STORY_GRAPH_IDS } from "@/lib/mock/story-graph";
import { ProjectDialog, type View } from "@/features/workspace/project-dialog";
import { LocationMapView } from "@/features/workspace/location-map-view";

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

async function openMapTab(user: ReturnType<typeof userEvent.setup>) {
  await renderProject();
  await user.click(screen.getByRole("tab", { name: "Narrative structure" }));
  const panel = await screen.findByRole("tabpanel", { name: "Narrative structure" });
  await user.click(within(panel).getByRole("button", { name: "Map" }));
  await within(panel).findByText(
    "Schematic from parent locations and regions; not real-world geography.",
  );
  return panel;
}

beforeEach(async () => {
  localStorage.clear();
  await mockInvoke("open_project", {
    path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
  });
});

describe("Location map in Narrative structure", () => {
  it("shows the schematic, inspector, keyboard navigation, and linked record actions", async () => {
    const user = userEvent.setup();
    const onOpenEntity = vi.fn();
    const onOpenScene = vi.fn();
    const onOpenEvent = vi.fn();
    const onOpenSource = vi.fn();
    await renderProject({
      onOpenStoryEntity: onOpenEntity,
      onOpenStoryScene: onOpenScene,
      onOpenStoryEvent: onOpenEvent,
      onStoryMapSource: onOpenSource,
    });
    await user.click(screen.getByRole("tab", { name: "Narrative structure" }));
    const panel = await screen.findByRole("tabpanel", { name: "Narrative structure" });
    await user.click(within(panel).getByRole("button", { name: "Map" }));

    expect(
      await within(panel).findByText(
        "Schematic from parent locations and regions; not real-world geography.",
      ),
    ).toBeInTheDocument();
    expect(
      within(panel).getByText("Showing 2 of 2 locations · 1 of 1 regions"),
    ).toBeInTheDocument();
    const region = within(panel).getByRole("region", { name: "Saltmere" });
    const schematic = within(region).getByRole("group", { name: "Saltmere region schematic" });
    const saltmereNode = within(schematic).getByRole("button", {
      name: "Saltmere, Saltmere region",
    });
    const inlandNode = within(schematic).getByRole("button", {
      name: "The Inland Road, Saltmere region",
    });
    expect(saltmereNode).toHaveAttribute("tabindex", "0");
    expect(inlandNode).toHaveAttribute("tabindex", "-1");

    const inspector = within(panel).getByRole("complementary");
    expect(
      within(inspector).getByText(/Select a location to inspect its region/),
    ).toBeInTheDocument();

    await user.click(saltmereNode);
    expect(await within(inspector).findByRole("heading", { name: "Saltmere" })).toBeInTheDocument();
    expect(within(inspector).getByText("Derived from location name")).toBeInTheDocument();
    expect(within(inspector).getByText("No parent")).toBeInTheDocument();
    expect(within(inspector).getByText("Unreviewed")).toBeInTheDocument();
    expect(within(inspector).getByText(/The harbour village where every map/)).toBeInTheDocument();
    expect(within(inspector).getByRole("button", { name: "The Inland Road" })).toBeInTheDocument();
    expect(
      within(inspector).getByRole("button", { name: "The Harbour Office" }),
    ).toBeInTheDocument();
    expect(within(inspector).getByText("The return")).toBeInTheDocument();
    expect(within(inspector).getByText("The boat returns")).toBeInTheDocument();
    expect(within(inspector).getByText(/The tide went out at dawn/)).toBeInTheDocument();

    await user.click(within(inspector).getByRole("button", { name: "Open location" }));
    expect(onOpenEntity).toHaveBeenCalledWith(STORY_GRAPH_IDS.harbour);
    await user.click(within(inspector).getByRole("button", { name: "Open scene" }));
    expect(onOpenScene).toHaveBeenCalledWith(expect.any(String), expect.any(String));
    await user.click(within(inspector).getByRole("button", { name: "Open event" }));
    expect(onOpenEvent).toHaveBeenCalledWith(expect.any(String));
    await user.click(within(inspector).getByRole("button", { name: "Open source" }));
    expect(onOpenSource).toHaveBeenCalledWith(
      expect.objectContaining({ documentId: expect.any(String) }),
    );

    await user.click(within(inspector).getByRole("button", { name: "The Inland Road" }));
    expect(
      await within(inspector).findByRole("heading", { name: "The Inland Road" }),
    ).toBeInTheDocument();
    expect(within(inspector).getByText("Derived from Saltmere")).toBeInTheDocument();
    expect(within(inspector).getByRole("button", { name: "Saltmere" })).toBeInTheDocument();

    act(() => saltmereNode.focus());
    await user.keyboard("{ArrowRight}");
    expect(inlandNode).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(
      await within(inspector).findByRole("heading", { name: "The Inland Road" }),
    ).toBeInTheDocument();
    await user.keyboard("{Home}");
    expect(saltmereNode).toHaveFocus();
    await user.keyboard("{End}");
    expect(inlandNode).toHaveFocus();

    const search = within(panel).getByLabelText("Search locations");
    search.blur();
    await user.keyboard("/");
    await waitFor(() => expect(search).toHaveFocus());
  });

  it("filters, resets, shows no-match, and switches to the table view", async () => {
    const user = userEvent.setup();
    const panel = await openMapTab(user);

    const search = within(panel).getByLabelText("Search locations");
    await user.type(search, "village that no longer exists");
    expect(within(panel).getByText(/Showing 1 of 2 locations/)).toBeInTheDocument();
    expect(within(panel).getByText(/1 of 1 regions/)).toBeInTheDocument();
    expect(
      within(panel).getByRole("button", { name: "The Inland Road, Saltmere region" }),
    ).toBeInTheDocument();
    expect(
      within(panel).queryByRole("button", { name: "Saltmere, Saltmere region" }),
    ).not.toBeInTheDocument();

    await user.clear(search);
    await user.type(search, "no such place");
    expect(within(panel).getByText("No locations match these filters.")).toBeInTheDocument();
    await user.click(within(panel).getByRole("button", { name: "Reset filters" }));
    expect(
      await within(panel).findByText("Showing 2 of 2 locations · 1 of 1 regions"),
    ).toBeInTheDocument();

    await user.selectOptions(within(panel).getByLabelText("Region"), "Saltmere");
    expect(
      within(panel).getByText("Showing 2 of 2 locations · 1 of 1 regions"),
    ).toBeInTheDocument();
    await user.selectOptions(within(panel).getByLabelText("Profile / review"), "confirmed");
    expect(within(panel).getByText("No locations match these filters.")).toBeInTheDocument();
    await user.click(within(panel).getByRole("button", { name: "Reset filters" }));

    await user.click(within(panel).getByRole("button", { name: "Table view" }));
    const table = within(panel).getByRole("region", { name: "Locations table" });
    expect(within(table).getByRole("columnheader", { name: "Location" })).toBeInTheDocument();
    expect(within(table).getByRole("columnheader", { name: "Region" })).toBeInTheDocument();
    expect(within(table).getByRole("columnheader", { name: "Source" })).toBeInTheDocument();
    expect(within(table).getByRole("columnheader", { name: "Parent" })).toBeInTheDocument();
    expect(within(table).getByRole("columnheader", { name: "Profile" })).toBeInTheDocument();
    expect(within(table).getByRole("columnheader", { name: "Linked records" })).toBeInTheDocument();
    expect(within(table).getAllByRole("row")).toHaveLength(3);
    expect(within(table).getByText("1 org · 1 scene · 1 event")).toBeInTheDocument();
    await user.click(within(table).getByRole("button", { name: "The Inland Road" }));
    const inspector = within(panel).getByRole("complementary");
    expect(
      await within(inspector).findByRole("heading", { name: "The Inland Road" }),
    ).toBeInTheDocument();
    await user.click(within(panel).getByRole("button", { name: "Show schematic" }));
    expect(
      within(panel).getByRole("group", { name: "Saltmere region schematic" }),
    ).toBeInTheDocument();
  });

  it("edits, validates, saves, and clears a region with focus return", async () => {
    const user = userEvent.setup();
    const panel = await openMapTab(user);
    await user.click(within(panel).getByRole("button", { name: "Saltmere, Saltmere region" }));
    const inspector = within(panel).getByRole("complementary");
    await user.click(within(inspector).getByRole("button", { name: "Edit region" }));

    let dialog = screen.getByRole("dialog", { name: "Edit region for Saltmere." });
    expect(within(dialog).getByLabelText("Region")).toHaveValue("");
    expect(
      within(dialog).getByText("Empty means derived. Existing regions are suggested as you type."),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Save region" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Enter a region name before saving.",
    );

    await user.type(within(dialog).getByLabelText("Region"), "The coast");
    await user.keyboard("{Control>}{Enter}{/Control}");
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Edit region for Saltmere." }),
      ).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(within(inspector).getByText("The coast")).toBeInTheDocument());
    expect(within(inspector).getByText("Yours")).toBeInTheDocument();
    expect(within(panel).getByRole("region", { name: "The coast" })).toBeInTheDocument();
    expect(
      within(panel).getByText("Showing 2 of 2 locations · 1 of 1 regions"),
    ).toBeInTheDocument();

    const editButton = within(inspector).getByRole("button", { name: "Edit region" });
    await user.click(editButton);
    dialog = screen.getByRole("dialog", { name: "Edit region for Saltmere." });
    expect(within(dialog).getByLabelText("Region")).toHaveValue("The coast");
    expect(
      document.querySelector('#location-region-suggestions option[value="The coast"]'),
    ).not.toBeNull();
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Edit region for Saltmere." }),
      ).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(within(inspector).getByRole("button", { name: "Edit region" })).toHaveFocus(),
    );

    await user.click(within(inspector).getByRole("button", { name: "Edit region" }));
    dialog = screen.getByRole("dialog", { name: "Edit region for Saltmere." });
    await user.click(within(dialog).getByRole("button", { name: "Clear saved region" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Edit region for Saltmere." }),
      ).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(within(inspector).getByText("Derived from location name")).toBeInTheDocument(),
    );
    expect(within(panel).getByRole("region", { name: "Saltmere" })).toBeInTheDocument();

    await user.click(within(inspector).getByRole("button", { name: "Edit region" }));
    dialog = screen.getByRole("dialog", { name: "Edit region for Saltmere." });
    await user.type(within(dialog).getByLabelText("Region"), "The coast");
    await user.click(within(dialog).getByRole("button", { name: "Save region" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Edit region for Saltmere." }),
      ).not.toBeInTheDocument(),
    );
    await user.click(within(inspector).getByRole("button", { name: "Edit region" }));
    dialog = screen.getByRole("dialog", { name: "Edit region for Saltmere." });
    await user.clear(within(dialog).getByLabelText("Region"));
    await user.click(within(dialog).getByRole("button", { name: "Save region" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Edit region for Saltmere." }),
      ).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(within(inspector).getByText("Derived from location name")).toBeInTheDocument(),
    );
  });

  it("shows an empty state that points to Entities", async () => {
    const user = userEvent.setup();
    const onOpenEntity = vi.fn();
    await mockInvoke("create_project", {
      input: { name: "Empty map project", parentDirectory: "~" },
    });
    await renderProject({ onOpenStoryEntity: onOpenEntity });
    await user.click(screen.getByRole("tab", { name: "Narrative structure" }));
    const panel = await screen.findByRole("tabpanel", { name: "Narrative structure" });
    await user.click(within(panel).getByRole("button", { name: "Map" }));
    expect(await within(panel).findByText("No locations yet.")).toBeInTheDocument();
    await user.click(within(panel).getByRole("button", { name: "Open Entities" }));
    expect(onOpenEntity).toHaveBeenCalledWith(null);
  });

  it("shows loading and error states with Retry", async () => {
    const refetch = vi.fn();
    const { rerender } = render(
      <LocationMapView
        locationMap={{ isPending: true } as UseQueryResult<LocationMap>}
        onOpenEntity={() => undefined}
        onOpenScene={() => undefined}
        onOpenEvent={() => undefined}
        onOpenSource={() => undefined}
      />,
    );
    expect(screen.getByText("Reading location map…")).toBeInTheDocument();

    rerender(
      <LocationMapView
        locationMap={
          {
            isPending: false,
            isError: true,
            error: new Error("Map unavailable"),
            refetch,
          } as unknown as UseQueryResult<LocationMap>
        }
        onOpenEntity={() => undefined}
        onOpenScene={() => undefined}
        onOpenEvent={() => undefined}
        onOpenSource={() => undefined}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Could not load the location map.");
    await userEvent.setup().click(screen.getByRole("button", { name: "Retry" }));
    expect(refetch).toHaveBeenCalled();
  });
});
