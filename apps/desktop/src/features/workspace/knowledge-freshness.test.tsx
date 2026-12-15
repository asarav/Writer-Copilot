import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { DocumentSummary, EntitySummary, WorkspaceSnapshot } from "@writer-copilot/contracts";
import { mockInvoke } from "@/lib/mock/mock-backend";
import { EntitiesDrawer } from "@/features/workspace/entities-drawer";

const control = vi.hoisted(() => ({
  gates: new Map<string, Promise<void>>(),
  releases: new Map<string, () => void>(),
  failures: new Map<string, Error>(),
}));

vi.mock("@/lib/mock/mock-backend", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/mock/mock-backend")>();
  return {
    ...actual,
    mockInvoke: async (command: string, args?: unknown) => {
      const gate = control.gates.get(command);
      if (gate) await gate;
      const failure = control.failures.get(command);
      if (failure) {
        control.failures.delete(command);
        throw failure;
      }
      return actual.mockInvoke(command, args);
    },
  };
});

const DEMO_PATH = "~/Documents/Writer Copilot/The Cartographer's Daughter";
const CLAIM = "The harbour gate is watched at night.";

function hold(command: string) {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  control.gates.set(command, gate);
  control.releases.set(command, release);
}

function release(command: string) {
  control.releases.get(command)?.();
  control.gates.delete(command);
  control.releases.delete(command);
  // Let the held queries resolve before a later hold reuses the command.
  return Promise.resolve();
}

function makeClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
}

function renderDrawer(documents: DocumentSummary[]) {
  return render(
    <QueryClientProvider client={makeClient()}>
      <EntitiesDrawer
        open
        onOpenChange={() => undefined}
        documents={documents}
        onOpenSource={() => undefined}
      />
    </QueryClientProvider>,
  );
}

let seedCount = 0;

async function seedLinkedKnowledge() {
  seedCount += 1;
  const name = `Mara ${seedCount}`;
  const claim = `${CLAIM} ${seedCount}`;
  const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
  const entity = (await mockInvoke("create_entity", {
    input: { name, kind: "character", description: null },
  })) as EntitySummary;
  const structure = (await mockInvoke("get_narrative_structure")) as {
    defaultFrameId: string;
  };
  const timeline = (await mockInvoke("create_narrative_timeline", {
    input: { parentId: null, label: `Main line ${seedCount}`, kind: "story", description: null },
  })) as { id: string };
  const event = (await mockInvoke("create_event", {
    input: {
      title: `Event ${seedCount}`,
      summary: null,
      frameId: structure.defaultFrameId,
      timelineId: timeline.id,
      locationEntityId: null,
      timeLabel: null,
      validFrom: null,
      validTo: null,
      order: { storyOrder: 1, revealOrder: 1, manuscriptOrder: 1 },
    },
  })) as { id: string; title: string };
  await mockInvoke("save_character_knowledge", {
    input: {
      knowledgeId: null,
      entityId: entity.id,
      claim,
      stance: "knows",
      accuracy: "accurate",
      frameId: structure.defaultFrameId,
      timelineId: timeline.id,
      eventId: event.id,
      timeLabel: "Night",
      validFrom: null,
      validTo: null,
    },
  });
  return { workspace, entity, timeline, event, name, claim };
}

beforeEach(async () => {
  control.gates.clear();
  control.releases.clear();
  control.failures.clear();
  localStorage.clear();
  await mockInvoke("open_project", { path: DEMO_PATH });
});

describe("CharacterKnowledgeDialog story context freshness", () => {
  it("does not flash existing context as archived while structure and events load", async () => {
    const user = userEvent.setup();
    const { workspace, timeline, event, name, claim } = await seedLinkedKnowledge();
    renderDrawer(workspace.documents);

    await user.click(await screen.findByRole("button", { name: new RegExp(`^${name}`) }));
    const card = (await screen.findByText(claim, { exact: true })).closest("li") as HTMLLIElement;
    hold("get_narrative_structure");
    hold("list_events");
    await user.click(within(card).getByRole("button", { name: "Edit" }));
    const dialog = screen.getByRole("dialog", { name: "Edit knowledge record." });

    expect(within(dialog).getByText("Reading story context…")).toBeInTheDocument();
    const frameSelect = within(dialog).getByLabelText("Frame");
    const timelineSelect = within(dialog).getByLabelText("Timeline");
    const eventSelect = within(dialog).getByLabelText("Related event");
    expect(frameSelect).toBeDisabled();
    expect(timelineSelect).toBeDisabled();
    expect(eventSelect).toBeDisabled();
    expect(within(dialog).queryByText(/\(archived\)/)).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Save knowledge" })).toBeDisabled();

    await release("get_narrative_structure");
    await release("list_events");
    await waitFor(() => expect(eventSelect).toBeEnabled());
    expect(eventSelect).toHaveValue(event.id);
    expect(within(eventSelect).getByText(event.title)).toBeInTheDocument();
    expect(frameSelect).toBeEnabled();
    expect(timelineSelect).toHaveValue(timeline.id);
    expect(within(dialog).queryByText(/\(archived\)/)).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Save knowledge" })).toBeEnabled();
  });

  it("shows an archived event only after it loads and requires an active replacement", async () => {
    const user = userEvent.setup();
    const { workspace, event, name, claim } = await seedLinkedKnowledge();
    await mockInvoke("archive_event", { eventId: event.id });
    renderDrawer(workspace.documents);

    await user.click(await screen.findByRole("button", { name: new RegExp(`^${name}`) }));
    const card = (await screen.findByText(claim, { exact: true })).closest("li") as HTMLLIElement;
    await user.click(within(card).getByRole("button", { name: "Edit" }));
    const dialog = screen.getByRole("dialog", { name: "Edit knowledge record." });
    const eventSelect = within(dialog).getByLabelText("Related event");

    expect(await within(eventSelect).findByText(`${event.title} (archived)`)).toBeInTheDocument();
    expect(eventSelect).toHaveValue(event.id);
    const save = within(dialog).getByRole("button", { name: "Save knowledge" });
    expect(save).toBeDisabled();
    await user.selectOptions(eventSelect, "");
    expect(eventSelect).toHaveValue("");
    await waitFor(() => expect(save).toBeEnabled());
    await user.click(save);
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await waitFor(() => expect(within(card).queryByText(/Event ·/)).not.toBeInTheDocument());
  });

  it("keeps the dialog blocked and values unlabelled as archived when story context fails", async () => {
    const user = userEvent.setup();
    const { workspace, event, name, claim } = await seedLinkedKnowledge();
    renderDrawer(workspace.documents);

    await user.click(await screen.findByRole("button", { name: new RegExp(`^${name}`) }));
    const card = (await screen.findByText(claim, { exact: true })).closest("li") as HTMLLIElement;
    control.failures.set("get_narrative_structure", new Error("Story structure unavailable."));
    await user.click(within(card).getByRole("button", { name: "Edit" }));
    const dialog = screen.getByRole("dialog", { name: "Edit knowledge record." });

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Story structure unavailable.",
    );
    expect(within(dialog).getByLabelText("Frame")).toBeDisabled();
    expect(within(dialog).getByLabelText("Related event")).toHaveValue(event.id);
    expect(within(dialog).queryByText(/\(archived\)/)).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Save knowledge" })).toBeDisabled();
  });
});
