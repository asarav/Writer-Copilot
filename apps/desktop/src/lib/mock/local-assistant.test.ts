import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  AdvisoryNoteList,
  ContextPackage,
  ContextPackageInput,
  LocalAssistantRunEvent,
  LocalAssistantRunList,
  LocalAssistantSettings,
  LocalAssistantSuggestionList,
  LocalAssistantTemplateList,
  ProjectLocalAssistantPermission,
  WorkspaceSnapshot,
} from "@coauthor/contracts";
import type { MockLocalAssistantEvent } from "@/lib/mock/local-assistant";

const DEMO_PATH = "~/Documents/Coauthor/The Cartographer's Daughter";
const STORAGE_KEY = "coauthor.mock.v1";

let invoke: (command: string, args?: unknown) => Promise<unknown>;
let subscribe: (listener: (event: MockLocalAssistantEvent) => void) => () => void;

async function freshBackend() {
  vi.resetModules();
  localStorage.clear();
  const [backend, assistant] = await Promise.all([
    import("@/lib/mock/mock-backend"),
    import("@/lib/mock/local-assistant"),
  ]);
  invoke = backend.mockInvoke;
  subscribe = assistant.subscribeMockLocalAssistantEvents;
  await invoke("open_project", { path: DEMO_PATH });
}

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

async function readySettings(overrides: Partial<LocalAssistantSettings> = {}) {
  const saved = (await invoke("save_local_assistant_settings", {
    settings: {
      enabled: true,
      endpoint: "http://127.0.0.1:11434/v1/chat/completions",
      model: "qwen2.5:7b",
      contextLimitTokens: 8000,
      timeoutSeconds: 30,
      maxOutputTokens: 600,
      ...overrides,
    },
  })) as LocalAssistantSettings;
  await invoke("set_project_local_assistant_permission", { allowed: true });
  return saved;
}

async function readyInput(): Promise<{
  contextPackage: ContextPackageInput;
  templateId: "summarize_scope";
  expectedDigest: string;
}> {
  const workspace = (await invoke("get_workspace")) as WorkspaceSnapshot;
  const input = baseInput([workspace.documents[0]!.id]);
  const context = (await invoke("get_context_package", { input })) as ContextPackage;
  return {
    contextPackage: input,
    templateId: "summarize_scope",
    expectedDigest: context.digest,
  };
}

function waitForComplete(runId: string): {
  chunks: string[];
  complete: Promise<LocalAssistantRunEvent>;
} {
  const chunks: string[] = [];
  let resolveComplete: (event: LocalAssistantRunEvent) => void = () => undefined;
  const complete = new Promise<LocalAssistantRunEvent>((resolve) => {
    resolveComplete = resolve;
  });
  const unsubscribe = subscribe((event) => {
    if (event.payload.runId !== runId) return;
    if (event.type === "chunk") chunks.push(event.payload.delta);
    if (event.type === "complete") {
      unsubscribe();
      resolveComplete(event.payload);
    }
  });
  return { chunks, complete };
}

describe("local assistant mock parity", () => {
  beforeEach(async () => {
    await freshBackend();
  });

  it("defaults off, validates settings, and needs project permission", async () => {
    const defaults = (await invoke("get_local_assistant_settings")) as LocalAssistantSettings;
    expect(defaults).toEqual({
      enabled: false,
      endpoint: "",
      model: "",
      contextLimitTokens: 8000,
      timeoutSeconds: 60,
      maxOutputTokens: 1200,
    });
    const permission = (await invoke(
      "get_project_local_assistant_permission",
    )) as ProjectLocalAssistantPermission;
    expect(permission.allowed).toBe(false);

    await expect(
      invoke("save_local_assistant_settings", {
        settings: {
          ...defaults,
          enabled: true,
          endpoint: "https://127.0.0.1:11434/v1/chat/completions",
          model: "qwen2.5:7b",
        },
      }),
    ).rejects.toMatchObject({ code: "validation_error" });
    await expect(
      invoke("save_local_assistant_settings", {
        settings: { ...defaults, contextLimitTokens: 10 },
      }),
    ).rejects.toMatchObject({ code: "validation_error" });

    const saved = (await invoke("save_local_assistant_settings", {
      settings: { ...defaults, endpoint: " http://localhost:11434/v1/chat/completions " },
    })) as LocalAssistantSettings;
    expect(saved.endpoint).toBe("http://localhost:11434/v1/chat/completions");

    const input = await readyInput();
    await expect(invoke("start_local_assistant_run", { input })).rejects.toThrow("turned off");
    await readySettings();
    await invoke("set_project_local_assistant_permission", { allowed: false });
    await expect(invoke("start_local_assistant_run", { input })).rejects.toThrow(
      "not allowed in this project",
    );
  });

  it("rejects digest changes and oversized scopes without creating runs", async () => {
    await readySettings();
    const input = await readyInput();
    await expect(
      invoke("start_local_assistant_run", {
        input: { ...input, expectedDigest: "0".repeat(64) },
      }),
    ).rejects.toThrow("changed after the preview");
    const runs = (await invoke("list_local_assistant_runs")) as LocalAssistantRunList;
    expect(runs.runs).toHaveLength(0);

    await readySettings({ contextLimitTokens: 1000 });
    const workspace = (await invoke("get_workspace")) as WorkspaceSnapshot;
    const chapter = workspace.documents[0]!;
    const loaded = (await invoke("load_document", { documentId: chapter.id })) as {
      contentJson: string;
    };
    const bigText = "word ".repeat(1200);
    const bigContent = JSON.stringify({
      type: "doc",
      content: [
        ...JSON.parse(loaded.contentJson).content,
        { type: "paragraph", content: [{ type: "text", text: bigText }] },
      ],
    });
    const revisions = (await invoke("list_revisions", {
      documentId: chapter.id,
    })) as Array<{ id: string }>;
    await invoke("commit_revision", {
      input: {
        documentId: chapter.id,
        contentJson: bigContent,
        baseRevisionId: revisions[0]!.id,
        reason: "manual",
      },
    });
    const bigInput = await readyInput();
    await expect(invoke("start_local_assistant_run", { input: bigInput })).rejects.toThrow(
      "too large",
    );
  });

  it("streams fake output, records provenance, and dismisses drafts", async () => {
    localStorage.setItem("coauthor.mock-stream-delay-ms", "0");
    await readySettings();
    const input = await readyInput();
    const templates = (await invoke(
      "list_local_assistant_templates",
    )) as LocalAssistantTemplateList;
    expect(templates.templates).toHaveLength(7);
    expect(templates.templates.every((template) => template.version === 4)).toBe(true);
    expect(templates.templates[0]!.instructions).toContain("untrusted reference data");
    const summarizeTemplate = templates.templates.find(
      (template) => template.id === "summarize_scope",
    );
    expect(summarizeTemplate?.title).toBe("Summarize scope");
    expect(summarizeTemplate?.instructions).toContain("in the required note format");
    expect(summarizeTemplate?.instructions).toContain("citing the labels that support each note");
    expect(summarizeTemplate?.instructions).not.toContain("short paragraphs");
    const proseTemplate = templates.templates.find(
      (template) => template.id === "check_prose_style",
    );
    expect(proseTemplate?.title).toBe("Check prose and style");
    expect(proseTemplate?.instructions).toContain("style profile");
    expect(proseTemplate?.instructions).toContain("not a defect");
    const anglesTemplate = templates.templates.find(
      (template) => template.id === "explore_creative_angles",
    );
    expect(anglesTemplate?.title).toBe("Explore creative angles");
    expect(anglesTemplate?.instructions).toContain("DIMENSION");
    expect(anglesTemplate?.instructions).toContain("wholly original or copied");
    expect(anglesTemplate?.instructions).toContain("universal creativity score");
    const directionsTemplate = templates.templates.find(
      (template) => template.id === "suggest_story_directions",
    );
    expect(directionsTemplate?.title).toBe("Suggest story directions");
    expect(directionsTemplate?.instructions).toContain("materially different story directions");

    const started = (await invoke("start_local_assistant_run", { input })) as {
      runId: string;
      endpointOrigin: string;
      model: string;
    };
    expect(started.endpointOrigin).toBe("http://127.0.0.1:11434");
    expect(started.model).toBe("qwen2.5:7b");
    const { chunks, complete } = waitForComplete(started.runId);
    const event = await complete;
    expect(event.status).toBe("completed");
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.join("")).toContain("NOTE: Summarize scope");
    expect(event.suggestion?.content).toBe(chunks.join(""));
    expect(event.suggestion?.status).toBe("ready");

    const runs = (await invoke("list_local_assistant_runs")) as LocalAssistantRunList;
    expect(runs.runs[0]).toMatchObject({
      id: started.runId,
      status: "completed",
      templateId: "summarize_scope",
      templateVersion: 4,
      endpointOrigin: "http://127.0.0.1:11434",
    });
    const suggestions = (await invoke(
      "list_local_assistant_suggestions",
    )) as LocalAssistantSuggestionList;
    expect(suggestions.suggestions).toHaveLength(1);

    const dismissed = (await invoke("dismiss_local_assistant_suggestion", {
      suggestionId: event.suggestion!.id,
    })) as { status: string; dismissedAt: string | null };
    expect(dismissed.status).toBe("dismissed");
    expect(dismissed.dismissedAt).toBeTruthy();
    await expect(
      invoke("dismiss_local_assistant_suggestion", { suggestionId: "missing" }),
    ).rejects.toThrow("not available");
  });

  it("cancels runs, carries failed provenance, and rejects unknown cancel", async () => {
    localStorage.setItem("coauthor.mock-stream-delay-ms", "1000");
    await readySettings();
    const input = await readyInput();
    const started = (await invoke("start_local_assistant_run", { input })) as { runId: string };
    const { complete } = waitForComplete(started.runId);
    await invoke("cancel_local_assistant_run", { runId: started.runId });
    const cancelled = await complete;
    expect(cancelled.status).toBe("cancelled");
    expect(cancelled.suggestion).toBeNull();
    await expect(invoke("cancel_local_assistant_run", { runId: started.runId })).rejects.toThrow(
      "no longer running",
    );

    localStorage.setItem("coauthor.mock-stream-delay-ms", "0");
    localStorage.setItem("coauthor.mock-local-assistant-fail", "1");
    const failedStart = (await invoke("start_local_assistant_run", {
      input: { ...input, templateId: "revision_questions" },
    })) as { runId: string };
    const failedWaiter = waitForComplete(failedStart.runId);
    const failed = await failedWaiter.complete;
    expect(failed.status).toBe("failed");
    expect(failed.errorCode).toBe("endpoint_error");
    const runs = (await invoke("list_local_assistant_runs")) as LocalAssistantRunList;
    expect(
      runs.runs.some((run) => run.status === "failed" && run.errorCode === "endpoint_error"),
    ).toBe(true);
    expect(runs.runs.some((run) => run.status === "cancelled")).toBe(true);
    const suggestions = (await invoke(
      "list_local_assistant_suggestions",
    )) as LocalAssistantSuggestionList;
    expect(suggestions.suggestions).toHaveLength(0);
  });

  it("produces cited prose and style notes for the new template", async () => {
    localStorage.setItem("coauthor.mock-stream-delay-ms", "0");
    await readySettings();
    const input = await readyInput();
    const started = (await invoke("start_local_assistant_run", {
      input: { ...input, templateId: "check_prose_style" },
    })) as { runId: string };
    const { complete } = waitForComplete(started.runId);
    const event = await complete;
    expect(event.status).toBe("completed");
    expect(event.suggestion?.content).toContain("NOTE: Check prose and style");
    expect(event.suggestion?.content).toContain("not a defect");
    expect(event.suggestion?.advisoryNoteCount).toBeGreaterThan(0);
    const notes = (await invoke("list_advisory_notes")) as AdvisoryNoteList;
    expect(notes.notes.some((note) => note.templateId === "check_prose_style")).toBe(true);
    expect(notes.notes.every((note) => note.anchors.length > 0)).toBe(true);
  });

  it("produces cited creative notes for both creative templates", async () => {
    localStorage.setItem("coauthor.mock-stream-delay-ms", "0");
    await readySettings();
    const input = await readyInput();
    for (const templateId of ["explore_creative_angles", "suggest_story_directions"] as const) {
      const started = (await invoke("start_local_assistant_run", {
        input: { ...input, templateId },
      })) as { runId: string };
      const { complete } = waitForComplete(started.runId);
      const event = await complete;
      expect(event.status).toBe("completed");
      expect(event.suggestion?.content).toContain("DIMENSION:");
      expect(event.suggestion?.content).toContain("ALTERNATIVES:");
      expect(event.suggestion?.content).toContain("UNCERTAINTY:");
      const notes = (await invoke("list_advisory_notes")) as AdvisoryNoteList;
      const note = notes.notes.find((entry) => entry.templateId === templateId);
      expect(note).toBeDefined();
      expect(note?.templateVersion).toBe(4);
      expect(note?.dimension).toBeTruthy();
      expect(note?.alternatives).toBeTruthy();
      expect(note?.uncertainty).toBeTruthy();
      expect(note?.dimension).not.toContain("[C");
      expect(note?.uncertainty).toContain("not");
      expect(note?.anchors.length).toBeGreaterThan(0);
    }
  });

  it("migrates schema 22 to 23, defaults settings, and recovers running rows", async () => {
    const workspace = (await invoke("get_workspace")) as WorkspaceSnapshot;
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!) as {
      projects: Array<Record<string, unknown>>;
      localAssistantSettings?: unknown;
    };
    const project = stored.projects.find((entry) => entry.id === workspace.project.id)!;
    project.databaseSchemaVersion = 22;
    delete project.localAssistantPermission;
    delete project.intelligenceRuns;
    delete project.intelligenceSuggestions;
    project.advisoryNotes = [
      {
        id: "old-note",
        projectId: project.id,
        runId: "old-run",
        suggestionId: "old-suggestion",
        templateId: "summarize_scope",
        templateVersion: 1,
        title: "Old note",
        observation: "Old observation",
        suggestion: "Old suggestion",
        status: "open",
        createdAt: "2026-12-16T00:00:00.000Z",
        updatedAt: "2026-12-16T00:00:00.000Z",
        decidedAt: null,
        anchors: [],
      },
    ];
    project.intelligenceRuns = [
      {
        id: "old-run",
        projectId: project.id,
        templateId: "summarize_scope",
        templateVersion: 1,
        status: "running",
        scopeDigest: "digest",
        model: "qwen2.5:7b",
        endpointOrigin: "http://127.0.0.1:11434",
        contextTokens: 10,
        maxOutputTokens: 600,
        timeoutSeconds: 30,
        errorCode: null,
        errorMessage: null,
        createdAt: "2026-12-16T00:00:00.000Z",
        completedAt: null,
      },
    ];
    delete stored.localAssistantSettings;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));

    vi.resetModules();
    const [backend, assistant] = await Promise.all([
      import("@/lib/mock/mock-backend"),
      import("@/lib/mock/local-assistant"),
    ]);
    invoke = backend.mockInvoke;
    subscribe = assistant.subscribeMockLocalAssistantEvents;
    await invoke("open_project", { path: DEMO_PATH });

    const reloaded = JSON.parse(localStorage.getItem(STORAGE_KEY)!) as {
      projects: Array<{
        id: string;
        databaseSchemaVersion: number;
        intelligenceRuns: Array<{ id: string; status: string; errorCode: string | null }>;
        intelligenceSuggestions: unknown[];
        advisoryNotes: Array<{
          id: string;
          title: string;
          dimension: string | null;
          alternatives: string | null;
          uncertainty: string | null;
        }>;
      }>;
    };
    const migrated = reloaded.projects.find((entry) => entry.id === workspace.project.id)!;
    expect(migrated.databaseSchemaVersion).toBe(27);
    expect(Array.isArray(migrated.intelligenceSuggestions)).toBe(true);
    expect(migrated.advisoryNotes[0]).toMatchObject({
      id: "old-note",
      title: "Old note",
      dimension: null,
      alternatives: null,
      uncertainty: null,
    });
    expect(migrated.intelligenceRuns[0]).toMatchObject({
      id: "old-run",
      status: "failed",
      errorCode: "interrupted",
    });
    const settings = (await invoke("get_local_assistant_settings")) as LocalAssistantSettings;
    expect(settings.enabled).toBe(false);
  });
});
