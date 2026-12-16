import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type {
  DocumentSummary,
  EntitySummary,
  NarrativeEvent,
  WorkspaceSnapshot,
} from "@writer-copilot/contracts";
import { mockInvoke } from "@/lib/mock/mock-backend";
import { modShortcut } from "@/lib/shortcuts";
import { EntitiesDrawer } from "@/features/workspace/entities-drawer";
import {
  EntityWorldHistorySection,
  EventWorldConsequencesSection,
} from "@/features/workspace/world-transitions-section";
import { ScenesAndEventsDrawer } from "@/features/workspace/scenes-and-events-drawer";
import type { SourceOpenHandler } from "@/features/workspace/source-target";

const DEMO_PATH = "~/Documents/Writer Copilot/The Cartographer's Daughter";

function makeClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
}

function renderEntities(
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

function renderEvents(documents: DocumentSummary[]) {
  const queryClient = makeClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <ScenesAndEventsDrawer
        open
        onOpenChange={() => undefined}
        documents={documents}
        view="events"
        onViewChange={() => undefined}
        onOpenSource={() => undefined}
      />
    </QueryClientProvider>,
  );
}

async function createLocation(name = "Harbour"): Promise<EntitySummary> {
  return (await mockInvoke("create_entity", {
    input: { name, kind: "location", description: null },
  })) as EntitySummary;
}

async function seedContext() {
  const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
  const eventList = (await mockInvoke("list_events")) as NarrativeEvent[];
  const event = eventList.find((entry) => !entry.archivedAt);
  if (!event) throw new Error("Seeded project needs an event.");
  return { workspace, event };
}

beforeEach(async () => {
  localStorage.clear();
  await mockInvoke("open_project", { path: DEMO_PATH });
});

describe("World state transitions", () => {
  it("records, reviews, edits, supersedes, archives, and attaches evidence from an entity history", async () => {
    const user = userEvent.setup();
    const { workspace, event } = await seedContext();
    await createLocation();
    const onOpenSource = vi.fn();
    renderEntities(workspace.documents, onOpenSource);

    await user.click(await screen.findByRole("button", { name: /^Harbour/ }));
    expect(await screen.findByText(/No world state changes recorded yet/)).toBeInTheDocument();
    const addButton = screen.getByRole("button", { name: "Record a world change" });

    await user.click(addButton);
    let dialog = screen.getByRole("dialog", { name: "Record a world change." });
    await waitFor(() => expect(within(dialog).getByLabelText("Triggered by event")).toHaveFocus());
    expect(within(dialog).getByText(`${modShortcut("Enter")} to save`)).toBeInTheDocument();
    const submit = within(dialog).getByRole("button", { name: "Record world change" });
    expect(submit).toBeDisabled();
    await user.selectOptions(within(dialog).getByLabelText("Triggered by event"), event.id);
    await user.type(within(dialog).getByLabelText("Prior state"), "The harbour is open.");
    await user.type(within(dialog).getByLabelText("New state"), "The harbour is closed.");
    await user.selectOptions(within(dialog).getByLabelText("Basis"), "hypothesis");
    await user.keyboard("{Control>}{Enter}{/Control}");
    await waitFor(() => expect(dialog).not.toBeInTheDocument());

    const card = await screen.findByRole("listitem", {
      name: /World change for Harbour: The harbour is open\. to The harbour is closed\./,
    });
    expect(within(card).getByText("Hypothesis")).toBeInTheDocument();
    expect(within(card).getByText("Prior state → new state")).toBeInTheDocument();
    await waitFor(() => expect(card).toHaveFocus());

    await user.click(within(card).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(within(card).getByText("Confirmed")).toBeInTheDocument());
    await waitFor(() => expect(card).toHaveFocus());
    await user.click(within(card).getByRole("button", { name: "Defer" }));
    await waitFor(() => expect(within(card).getByText("Deferred")).toBeInTheDocument());
    await waitFor(() => expect(card).toHaveFocus());

    await user.click(within(card).getByRole("button", { name: "Supersede" }));
    let supersedeDialog = screen.getByRole("dialog", { name: "Supersede this world change?" });
    await user.click(within(supersedeDialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(within(card).getByRole("button", { name: "Edit" })).toHaveFocus());
    await user.click(within(card).getByRole("button", { name: "Supersede" }));
    supersedeDialog = screen.getByRole("dialog", { name: "Supersede this world change?" });
    await user.click(within(supersedeDialog).getByRole("button", { name: "Supersede change" }));
    await waitFor(() => expect(within(card).getByText("Superseded")).toBeInTheDocument());
    await waitFor(() => expect(card).toHaveFocus());
    expect(within(card).getByRole("button", { name: "Edit" })).toBeDisabled();

    await user.click(addButton);
    dialog = screen.getByRole("dialog", { name: "Record a world change." });
    await user.selectOptions(within(dialog).getByLabelText("Triggered by event"), event.id);
    await user.type(within(dialog).getByLabelText("Prior state"), "The guild meets.");
    await user.type(within(dialog).getByLabelText("New state"), "The guild waits.");
    await user.click(within(dialog).getByRole("button", { name: "Record world change" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());

    const secondCard = await screen.findByRole("listitem", {
      name: /World change for Harbour: The guild meets\. to The guild waits\./,
    });
    await waitFor(() => expect(secondCard).toHaveFocus());

    await user.click(within(secondCard).getByRole("button", { name: "Attach" }));
    const evidenceDialog = screen.getByRole("dialog", { name: "Attach evidence." });
    await user.click(
      await within(evidenceDialog).findByRole("button", { name: "Attach evidence" }),
    );
    await waitFor(() => expect(evidenceDialog).not.toBeInTheDocument());
    expect(await within(secondCard).findByText(/The tide went out at dawn/)).toBeInTheDocument();
    await user.click(
      within(secondCard).getByRole("button", { name: "Open source for The Salt Road" }),
    );
    expect(onOpenSource).toHaveBeenCalledWith(
      expect.objectContaining({
        blockIndex: 0,
        charStart: null,
        charEnd: null,
      }),
    );
    const sourceTarget = onOpenSource.mock.calls[0]?.[0] as {
      documentId: string;
      revisionId: string;
    };
    expect(sourceTarget.documentId).toBeTruthy();
    expect(sourceTarget.revisionId).toBeTruthy();

    await user.click(
      within(secondCard).getByRole("button", { name: "Remove evidence from The Salt Road" }),
    );
    await waitFor(() =>
      expect(within(secondCard).queryByText(/The tide went out at dawn/)).not.toBeInTheDocument(),
    );

    await user.click(within(secondCard).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(within(secondCard).getByText("Confirmed")).toBeInTheDocument());
    await waitFor(() => expect(secondCard).toHaveFocus());
    await user.click(within(secondCard).getByRole("button", { name: "Edit" }));
    dialog = screen.getByRole("dialog", { name: "Edit world change." });
    await user.clear(within(dialog).getByLabelText("New state"));
    await user.type(within(dialog).getByLabelText("New state"), "The guild waits until dawn.");
    await user.click(within(dialog).getByRole("button", { name: "Save world change" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await within(secondCard).findByText("The guild waits until dawn.");
    expect(within(secondCard).getByText("Unreviewed")).toBeInTheDocument();
    await waitFor(() => expect(secondCard).toHaveFocus());

    await user.click(within(secondCard).getByRole("button", { name: "Archive" }));
    let archiveDialog = screen.getByRole("dialog", { name: "Archive this world change?" });
    await user.click(within(archiveDialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(within(secondCard).getByRole("button", { name: "Edit" })).toHaveFocus(),
    );
    await user.click(within(secondCard).getByRole("button", { name: "Archive" }));
    archiveDialog = screen.getByRole("dialog", { name: "Archive this world change?" });
    await user.click(within(archiveDialog).getByRole("button", { name: "Archive change" }));
    await waitFor(() =>
      expect(screen.queryByRole("listitem", { name: /The guild waits/ })).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(addButton).toHaveFocus());
  }, 20000);

  it("adds immediate and delayed consequences from the event record with the event preselected", async () => {
    const user = userEvent.setup();
    const { workspace } = await seedContext();
    const structure = (await mockInvoke("get_narrative_structure")) as {
      defaultFrameId: string;
    };
    const event = (await mockInvoke("create_event", {
      input: {
        title: "The storm at noon",
        summary: null,
        frameId: structure.defaultFrameId,
        timelineId: null,
        locationEntityId: null,
        timeLabel: null,
        validFrom: null,
        validTo: null,
        order: { storyOrder: 2, revealOrder: null, manuscriptOrder: null },
      },
    })) as NarrativeEvent;
    await createLocation("Quay");
    renderEvents(workspace.documents);
    await user.click(await screen.findByRole("button", { name: /The storm at noon/ }));

    const heading = await screen.findByRole("heading", { name: "World consequences" });
    const section = heading.closest("section");
    if (!section) throw new Error("World consequences section is missing.");
    expect(
      await within(section).findByText(/No world consequences recorded for this event yet/),
    ).toBeInTheDocument();

    await user.click(within(section).getByRole("button", { name: "Add consequence" }));
    let dialog = screen.getByRole("dialog", { name: "Record a world change." });
    await waitFor(() => expect(within(dialog).getByLabelText("Prior state")).toHaveFocus());
    const eventSelect = within(dialog).getByLabelText("Triggered by event");
    expect(eventSelect).toHaveValue(event.id);
    expect(eventSelect).toBeDisabled();
    const entitySelect = within(dialog).getByLabelText("Affected place or organization");
    await user.selectOptions(
      entitySelect,
      within(entitySelect).getByRole("option", { name: "Quay" }),
    );
    await user.type(within(dialog).getByLabelText("Prior state"), "The quay is open.");
    await user.type(within(dialog).getByLabelText("New state"), "The quay is closed.");
    await user.keyboard("{Control>}{Enter}{/Control}");
    await waitFor(() => expect(dialog).not.toBeInTheDocument());

    await user.click(within(section).getByRole("button", { name: "Add consequence" }));
    dialog = screen.getByRole("dialog", { name: "Record a world change." });
    expect(within(dialog).getByLabelText("Triggered by event")).toHaveValue(event.id);
    const entitySelectSecond = within(dialog).getByLabelText("Affected place or organization");
    await user.selectOptions(
      entitySelectSecond,
      within(entitySelectSecond).getByRole("option", { name: "Quay" }),
    );
    await user.type(within(dialog).getByLabelText("Prior state"), "The quay is closed.");
    await user.type(within(dialog).getByLabelText("New state"), "Trade resumes after a week.");
    await user.selectOptions(within(dialog).getByLabelText("Timing"), "delayed");
    await user.click(within(dialog).getByRole("button", { name: "Record world change" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());

    expect(
      await within(section).findByRole("heading", { name: "Immediate · 1" }),
    ).toBeInTheDocument();
    expect(within(section).getByRole("heading", { name: "Delayed · 1" })).toBeInTheDocument();
    const immediateList = within(section).getByRole("list", { name: "Immediate consequences" });
    const delayedList = within(section).getByRole("list", { name: "Delayed consequences" });
    expect(within(immediateList).getByText("The quay is closed.")).toBeInTheDocument();
    expect(within(delayedList).getByText("Trade resumes after a week.")).toBeInTheDocument();
  });

  it("filters world history by status, resets an empty filter, and offers the latest confirmed prior state", async () => {
    const user = userEvent.setup();
    const { workspace, event } = await seedContext();
    const structure = (await mockInvoke("get_narrative_structure")) as { defaultFrameId: string };
    const harbour = await createLocation("Tide Gate");
    const input = {
      transitionId: null,
      affectedEntityId: harbour.id,
      eventId: event.id,
      frameId: structure.defaultFrameId,
      timelineId: null,
      timing: "immediate",
      consequenceCategory: "political",
      directness: "direct",
      basis: "explicit",
      certainty: "certain",
      validFrom: null,
      validTo: null,
    };
    const confirmed = (await mockInvoke("save_world_transition", {
      input: { ...input, priorState: "Open harbour", newState: "Closed harbour" },
    })) as { id: string };
    await mockInvoke("save_world_transition", {
      input: { ...input, priorState: "Closed harbour", newState: "Reopened harbour" },
    });
    await mockInvoke("review_world_transition", {
      input: { transitionId: confirmed.id, status: "confirmed", note: null },
    });

    renderEntities(workspace.documents);
    await user.click(await screen.findByRole("button", { name: /^Tide Gate/ }));
    expect(await screen.findByRole("button", { name: "All · 2" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await user.click(screen.getByRole("button", { name: "Rejected · 0" }));
    expect(await screen.findByText("No world changes match this filter.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show all statuses" }));
    expect(screen.getByRole("button", { name: "All · 2" })).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("listitem", {
        name: /World change for Tide Gate: Closed harbour to Reopened harbour/,
      }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Record a world change" }));
    const dialog = screen.getByRole("dialog", { name: "Record a world change." });
    expect(within(dialog).getByLabelText("Prior state")).toHaveValue("");
    await user.click(within(dialog).getByRole("button", { name: "Use latest confirmed state" }));
    expect(within(dialog).getByLabelText("Prior state")).toHaveValue("Closed harbour");
  });

  it("keeps archived entity and event history readable without authoring actions", async () => {
    const { workspace, event } = await seedContext();
    const structure = (await mockInvoke("get_narrative_structure")) as { defaultFrameId: string };
    const location = await createLocation("Old Quay");
    const input = {
      transitionId: null,
      affectedEntityId: location.id,
      eventId: event.id,
      frameId: structure.defaultFrameId,
      timelineId: null,
      priorState: "Open",
      newState: "Closed",
      timing: "immediate",
      consequenceCategory: "political",
      directness: "direct",
      basis: "explicit",
      certainty: "certain",
      validFrom: null,
      validTo: null,
    };
    await mockInvoke("save_world_transition", { input });
    const createdEvent = (await mockInvoke("create_event", {
      input: {
        title: "The archiving storm",
        summary: null,
        frameId: structure.defaultFrameId,
        timelineId: null,
        locationEntityId: location.id,
        timeLabel: null,
        validFrom: null,
        validTo: null,
        order: { storyOrder: 20, revealOrder: null, manuscriptOrder: null },
      },
    })) as NarrativeEvent;
    await mockInvoke("save_world_transition", {
      input: { ...input, eventId: createdEvent.id },
    });
    await mockInvoke("archive_entity", { entityId: location.id });
    await mockInvoke("archive_event", { eventId: createdEvent.id });

    const queryClient = makeClient();
    const view = render(
      <QueryClientProvider client={queryClient}>
        <EntityWorldHistorySection
          entity={{ ...location, status: "archived" }}
          documents={workspace.documents}
          onOpenSource={() => undefined}
        />
      </QueryClientProvider>,
    );
    expect(await screen.findByText(/This record is archived\./)).toBeInTheDocument();
    expect((await screen.findAllByText("Closed")).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Record a world change" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirm" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Attach" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Archive" })).not.toBeInTheDocument();
    view.unmount();

    const eventView = render(
      <QueryClientProvider client={makeClient()}>
        <EventWorldConsequencesSection
          event={{ ...createdEvent, archivedAt: new Date().toISOString() }}
          documents={workspace.documents}
          onOpenSource={() => undefined}
        />
      </QueryClientProvider>,
    );
    expect(await screen.findByText(/This record is archived\./)).toBeInTheDocument();
    expect((await screen.findAllByText("Closed")).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Add consequence" })).not.toBeInTheDocument();
    eventView.unmount();
  });

  it("shows an advisory rule note for deterministic changes without mutating the record", async () => {
    const { workspace, event } = await seedContext();
    const frame = (await mockInvoke("create_narrative_frame", {
      input: {
        parentId: null,
        label: `Suggestion frame ${Date.now()}`,
        kind: "objective",
        description: null,
      },
    })) as { id: string };
    const location = await createLocation("Suggestion Quay");
    const transition = (await mockInvoke("save_world_transition", {
      input: {
        transitionId: null,
        affectedEntityId: location.id,
        eventId: event.id,
        frameId: frame.id,
        timelineId: null,
        priorState: "Quiet",
        newState: "Flooded",
        timing: "immediate",
        consequenceCategory: "environmental",
        directness: "direct",
        basis: "deterministic",
        certainty: "certain",
        validFrom: null,
        validTo: null,
      },
    })) as { id: string };
    const view = render(
      <QueryClientProvider client={makeClient()}>
        <EntityWorldHistorySection
          entity={location}
          documents={workspace.documents}
          onOpenSource={() => undefined}
        />
      </QueryClientProvider>,
    );
    expect(await screen.findByText("Rule note ·")).toBeInTheDocument();
    expect(screen.getByText("No active world rule matches this change.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirm" })).toBeInTheDocument();
    const stored = (await mockInvoke("list_world_transitions", {
      entityId: location.id,
      eventId: null,
    })) as Array<{ id: string; reviewStatus: string }>;
    expect(stored.find((entry) => entry.id === transition.id)?.reviewStatus).toBe("unreviewed");
    view.unmount();
  });
});
