import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type {
  AdvisoryNoteList,
  ContextPackage,
  ContextPackageInput,
  WorkspaceSnapshot,
} from "@writer-copilot/contracts";

const DEMO_PATH = "~/Documents/Writer Copilot/The Cartographer's Daughter";

type MockInvoke = (command: string, args?: unknown) => Promise<unknown>;
type Subscribe = (listener: (event: { type: string }) => void) => () => void;
type Component = typeof import("@/features/workspace/advisory-notes-section").AdvisoryNotesSection;

let mockInvoke: MockInvoke;
let subscribe: Subscribe;
let AdvisoryNotesSection: Component;

function baseInput(documentIds: string[]): ContextPackageInput {
  return {
    documentIds,
    selection: null,
    frameId: null,
    timelineId: null,
    revealLimit: null,
    includeStyleProfile: false,
    includeBriefMetrics: false,
    includeEntities: false,
    includeFacts: false,
    includeRelationships: false,
    includeScenes: false,
    includeEvents: false,
    includeCharacterStates: false,
    includeKnowledgeBoundaries: false,
    includeContinuity: false,
    includeMeaningRecords: false,
    includeSignals: false,
  };
}

async function freshBackend() {
  vi.resetModules();
  localStorage.clear();
  localStorage.setItem("writer-copilot.mock-stream-delay-ms", "0");
  const [backend, localAssistant, section] = await Promise.all([
    import("@/lib/mock/mock-backend"),
    import("@/lib/mock/local-assistant"),
    import("@/features/workspace/advisory-notes-section"),
  ]);
  mockInvoke = backend.mockInvoke;
  subscribe = localAssistant.subscribeMockLocalAssistantEvents as Subscribe;
  AdvisoryNotesSection = section.AdvisoryNotesSection;
  await mockInvoke("open_project", { path: DEMO_PATH });
}

async function runLocalDraft(
  templateId:
    | "revision_questions"
    | "explore_creative_angles"
    | "suggest_story_directions" = "revision_questions",
) {
  const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
  const input = baseInput([workspace.documents[0]!.id]);
  const contextPackage = (await mockInvoke("get_context_package", {
    input,
  })) as ContextPackage;
  await mockInvoke("save_local_assistant_settings", {
    settings: {
      enabled: true,
      endpoint: "http://127.0.0.1:11434/v1/chat/completions",
      model: "qwen2.5:7b",
      contextLimitTokens: 8000,
      timeoutSeconds: 30,
      maxOutputTokens: 600,
    },
  });
  await mockInvoke("set_project_local_assistant_permission", { allowed: true });
  let resolveComplete: ((event: unknown) => void) | null = null;
  const completed = new Promise<unknown>((resolve) => {
    resolveComplete = resolve;
  });
  const unsubscribe = subscribe((event) => {
    if (event.type === "complete") resolveComplete?.(event);
  });
  await mockInvoke("start_local_assistant_run", {
    input: {
      contextPackage: input,
      templateId,
      expectedDigest: contextPackage.digest,
    },
  });
  await completed;
  unsubscribe();
  return { workspace, input, contextPackage };
}

function renderSection() {
  const onOpenSource = vi.fn();
  const onOpenContextPreview = vi.fn();
  const onOpenRecord = vi.fn();
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <AdvisoryNotesSection
        projectId="any"
        onOpenSource={onOpenSource}
        onOpenContextPreview={onOpenContextPreview}
        onOpenRecord={onOpenRecord}
      />
    </QueryClientProvider>,
  );
  return { onOpenSource, onOpenContextPreview, onOpenRecord, queryClient };
}

function noteItems() {
  return screen
    .getAllByRole("listitem")
    .filter((item) => item.getAttribute("aria-labelledby")?.startsWith("advisory-note-"));
}

beforeEach(async () => {
  await freshBackend();
});

describe("AdvisoryNotesSection", () => {
  it("shows cited notes, opens a fresh passage, copies, and persists decisions", async () => {
    await runLocalDraft();
    const notes = (await mockInvoke("list_advisory_notes")) as AdvisoryNoteList;
    expect(notes.notes.length).toBeGreaterThan(0);
    expect(notes.notes[0]!.anchors[0]!.state).toBe("current");
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const { onOpenSource } = renderSection();
    expect(
      await screen.findByRole("heading", { name: "Advisory notes", level: 3 }),
    ).toBeInTheDocument();
    await waitFor(() => expect(noteItems().length).toBeGreaterThan(0));
    expect(
      screen.getAllByText(/Advisory only\. No manuscript or canon text is edited\./).length,
    ).toBeGreaterThan(0);
    const firstNote = noteItems()[0]!;
    expect(within(firstNote).getByText("Observation")).toBeInTheDocument();
    expect(within(firstNote).getByText("Suggestion")).toBeInTheDocument();
    expect(within(firstNote).getAllByText(/Suggest revision questions/i).length).toBeGreaterThan(0);

    const openPassage = within(firstNote).getAllByRole("button", { name: "Open passage" })[0]!;
    await user.click(openPassage);
    const chosenId = firstNote.getAttribute("aria-labelledby")!.replace("advisory-note-", "");
    const chosen = notes.notes.find((note) => note.id === chosenId)!;
    expect(onOpenSource).toHaveBeenCalledWith(
      expect.objectContaining({
        documentId: chosen.anchors.find((anchor) => anchor.kind === "manuscript")!.documentId,
        revisionId: chosen.anchors.find((anchor) => anchor.kind === "manuscript")!.revisionId,
        blockIndex: chosen.anchors.find((anchor) => anchor.kind === "manuscript")!.blockIndex,
      }),
    );

    await user.click(within(firstNote).getByRole("button", { name: "Copy note" }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("Observation:"));
    expect((await screen.findAllByText(/Note copied/)).length).toBeGreaterThan(0);

    const openBefore = noteItems().length;
    await user.click(within(firstNote).getByRole("button", { name: "Mark intentional" }));
    await waitFor(() => expect(noteItems().length).toBe(openBefore - 1));
    await user.click(screen.getByRole("button", { name: /Intentional \(1\)/ }));
    const intentionalNote = noteItems()[0]!;
    expect(within(intentionalNote).getByText("Intentional")).toBeInTheDocument();
    await user.click(within(intentionalNote).getByRole("button", { name: "Reopen" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: `Open (${openBefore})` })).toBeInTheDocument(),
    );
    await user.click(screen.getByRole("button", { name: `Open (${openBefore})` }));
    await waitFor(() => expect(noteItems().length).toBe(openBefore));
    const afterReload = (await mockInvoke("list_advisory_notes")) as AdvisoryNoteList;
    expect(afterReload.notes.find((note) => note.id === chosenId)!.status).toBe("open");
  });

  it("dismisses a note and keeps it under the Dismissed filter", async () => {
    await runLocalDraft();
    renderSection();
    await waitFor(() => expect(noteItems().length).toBeGreaterThan(0));
    const firstNote = noteItems()[0]!;
    const title = within(firstNote).getByRole("heading", { level: 4 }).textContent;
    await userEvent.setup().click(within(firstNote).getByRole("button", { name: "Dismiss" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Dismissed (1)" })).toBeInTheDocument(),
    );
    await userEvent.setup().click(screen.getByRole("button", { name: "Dismissed (1)" }));
    expect(await screen.findByRole("heading", { level: 4, name: title ?? "" })).toBeInTheDocument();
  });

  it("marks anchors stale after a new committed revision and disables Open passage", async () => {
    const { workspace } = await runLocalDraft();
    const document = workspace.documents[0]!;
    const revisions = (await mockInvoke("list_revisions", {
      documentId: document.id,
    })) as Array<{ id: string }>;
    await mockInvoke("commit_revision", {
      input: {
        documentId: document.id,
        contentJson: JSON.stringify({
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "A completely different opening line." }],
            },
          ],
        }),
        baseRevisionId: revisions[0]!.id,
        reason: "manual",
      },
    });

    renderSection();
    expect((await screen.findAllByText("Source changed")).length).toBeGreaterThan(0);
    expect((await screen.findAllByText("Changed")).length).toBeGreaterThan(0);
    expect(
      screen.getAllByText("The chapter changed since this note was made.").length,
    ).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Open passage" })).not.toBeInTheDocument();
  });

  it("shows creative fields, keeps decisions in the header, and copies them", async () => {
    await runLocalDraft("explore_creative_angles");
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    renderSection();
    await waitFor(() => expect(noteItems().length).toBeGreaterThan(0));
    const firstNote = noteItems()[0]!;
    expect(within(firstNote).getByText("Dimension")).toBeInTheDocument();
    expect(within(firstNote).getByText("Alternatives")).toBeInTheDocument();
    expect(within(firstNote).getByText("Uncertainty")).toBeInTheDocument();
    expect(
      within(firstNote).getAllByText(/Explore creative angles · template v4/i).length,
    ).toBeGreaterThan(0);
    const header = firstNote.firstElementChild as HTMLElement | null;
    expect(header).not.toBeNull();
    expect(within(header!).getByRole("button", { name: "Mark intentional" })).toBeInTheDocument();
    expect(within(header!).getByRole("button", { name: "Dismiss" })).toBeInTheDocument();
    await user.click(within(firstNote).getByRole("button", { name: "Copy note" }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("Dimension:"));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("Alternatives:"));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("Uncertainty:"));
  });

  it("shows an empty state without cited notes and offers Context preview", async () => {
    const { onOpenContextPreview } = renderSection();
    expect(await screen.findByText("No cited notes yet.")).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Open context preview" }));
    expect(onOpenContextPreview).toHaveBeenCalled();
  });
});
