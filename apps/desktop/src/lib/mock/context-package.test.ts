import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ContextPackage,
  ContextPackageInput,
  DocumentContent,
  WorkspaceSnapshot,
} from "@writer-copilot/contracts";

type Invoke = (command: string, args?: unknown) => Promise<unknown>;
let invoke: Invoke;
const DEMO_PATH = "~/Documents/Writer Copilot/The Cartographer's Daughter";

async function freshBackend() {
  vi.resetModules();
  localStorage.clear();
  const module = await import("@/lib/mock/mock-backend");
  invoke = module.mockInvoke;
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

async function allFlagsInput(documentIds: string[]): Promise<ContextPackageInput> {
  return {
    ...baseInput(documentIds),
    includeStyleProfile: true,
    includeBriefMetrics: true,
    includeEntities: true,
    includeFacts: true,
    includeRelationships: true,
    includeScenes: true,
    includeEvents: true,
    includeCharacterStates: true,
    includeKnowledgeBoundaries: true,
    includeContinuity: true,
    includeMeaningRecords: true,
    includeSignals: true,
  };
}

function paragraphContent(paragraphs: string[]): string {
  return JSON.stringify({
    type: "doc",
    content: paragraphs.map((text) => ({
      type: "paragraph",
      content: [{ type: "text", text }],
    })),
  });
}

describe("context package mock parity", () => {
  beforeEach(async () => {
    await freshBackend();
  });

  it("is deterministic, read-only, ordered, and covers the section contract", async () => {
    const workspace = (await invoke("get_workspace")) as WorkspaceSnapshot;
    const first = workspace.documents[0]!;
    const loaded = (await invoke("load_document", {
      documentId: first.id,
    })) as DocumentContent;
    await invoke("commit_revision", {
      input: {
        documentId: first.id,
        contentJson: paragraphContent(["First paragraph.", "Second paragraph."]),
        baseRevisionId: loaded.revisionId,
        reason: "manual",
      },
    });
    const input = await allFlagsInput(workspace.documents.map((doc) => doc.id));
    const firstPackage = (await invoke("get_context_package", { input })) as ContextPackage;
    const secondPackage = (await invoke("get_context_package", { input })) as ContextPackage;
    const after = (await invoke("load_document", {
      documentId: first.id,
    })) as DocumentContent;

    expect(after.contentJson).toBe(paragraphContent(["First paragraph.", "Second paragraph."]));
    expect(firstPackage.digest).toMatch(/^[0-9a-f]{64}$/);
    expect(firstPackage.digest).toBe(secondPackage.digest);
    expect(firstPackage.projectId).toBe(workspace.project.id);
    expect(firstPackage.scope.revisionPolicy).toBe("committed");
    expect(firstPackage.scope.documents).toHaveLength(workspace.documents.length);
    expect(firstPackage.scope.documents[0]).toMatchObject({
      documentId: first.id,
      title: "The Salt Road",
      blockStart: null,
      blockEnd: null,
    });
    expect(firstPackage.sections.map((section) => section.kind)).toEqual([
      "manuscript",
      "style_profile",
      "brief_metrics",
      "entities",
      "facts",
      "relationships",
      "scenes",
      "events",
      "character_states",
      "knowledge_boundaries",
      "continuity",
      "meaning_records",
      "editorial_signals",
    ]);
    const manuscript = firstPackage.sections[0]!;
    expect(manuscript.title).toBe("Manuscript passages");
    expect(manuscript.entries[0]).toMatchObject({
      kind: "manuscript_block",
      title: "The Salt Road · Block 1",
      content: "First paragraph.",
    });
    expect(manuscript.entries[1]?.content).toBe("Second paragraph.");
    expect(manuscript.entries[0]?.source).toMatchObject({
      documentId: first.id,
      documentTitle: "The Salt Road",
      revisionNumber: 2,
      blockIndex: 0,
    });
    expect(
      firstPackage.exclusions.some(
        (item) => item.category === "style_profile" && item.reason === "No style profile is saved.",
      ),
    ).toBe(true);
    expect(firstPackage.estimatedTokens).toBeGreaterThan(0);
    expect(firstPackage.maxTokens).toBe(12_000);
    expect(firstPackage.warningThresholdTokens).toBe(2_000);
    expect(firstPackage.tokenCharacterRatio).toBe(4);
    expect(firstPackage.budgetStatus).toBe("ok");
    expect(firstPackage.warnings).toEqual([]);
  });

  it("limits a passage, rejects invalid scope, and reports off-flag exclusions", async () => {
    const workspace = (await invoke("get_workspace")) as WorkspaceSnapshot;
    const first = workspace.documents[0]!;
    const loaded = (await invoke("load_document", {
      documentId: first.id,
    })) as DocumentContent;
    await invoke("commit_revision", {
      input: {
        documentId: first.id,
        contentJson: paragraphContent([
          "First paragraph.",
          "Second paragraph.",
          "Third paragraph.",
        ]),
        baseRevisionId: loaded.revisionId,
        reason: "manual",
      },
    });

    const selectionInput: ContextPackageInput = {
      ...baseInput([first.id]),
      documentIds: [],
      selection: { documentId: first.id, startBlock: 1, endBlock: 1 },
      includeStyleProfile: true,
      includeBriefMetrics: true,
    };
    const selected = (await invoke("get_context_package", {
      input: selectionInput,
    })) as ContextPackage;
    expect(selected.scope.documents[0]).toMatchObject({
      blockStart: 1,
      blockEnd: 1,
    });
    const manuscript = selected.sections[0]!;
    expect(manuscript.entries).toHaveLength(1);
    expect(manuscript.entries[0]?.content).toBe("Second paragraph.");
    expect(manuscript.entries[0]?.source.blockIndex).toBe(1);
    expect(
      selected.exclusions.some(
        (item) => item.label === "Blocks outside the passage" && item.count === 2,
      ),
    ).toBe(true);
    expect(
      selected.exclusions.some(
        (item) =>
          item.label === "Chapters not selected" && item.count === workspace.documents.length - 1,
      ),
    ).toBe(true);

    const omitted = (await invoke("get_context_package", {
      input: baseInput([first.id]),
    })) as ContextPackage;
    expect(omitted.sections.map((section) => section.kind)).toEqual(["manuscript"]);
    expect(
      omitted.exclusions.some(
        (item) =>
          item.category === "brief_metrics" &&
          item.count === 1 &&
          item.reason === "Not included by scope.",
      ),
    ).toBe(true);
    expect(
      omitted.exclusions.some((item) => item.category === "entities" && item.count === 5),
    ).toBe(true);

    await expect(
      invoke("get_context_package", {
        input: {
          ...baseInput([first.id]),
          selection: { documentId: first.id, startBlock: 0, endBlock: 0 },
        },
      }),
    ).rejects.toThrow(/not both/);
    await expect(
      invoke("get_context_package", {
        input: baseInput([]),
      }),
    ).rejects.toThrow(/Choose at least one chapter/);
    await expect(
      invoke("get_context_package", {
        input: baseInput(["another-project-document"]),
      }),
    ).rejects.toThrow(/not part of this project/);
    await expect(
      invoke("get_context_package", {
        input: {
          ...baseInput([first.id]),
          selection: { documentId: first.id, startBlock: 2, endBlock: 1 },
          documentIds: [],
        },
      }),
    ).rejects.toThrow(/start block/);

    const archived = (await invoke("create_document", {
      input: {
        bookId: workspace.books[0]!.id,
        parentId: null,
        kind: "chapter",
        title: "Archived Chapter",
      },
    })) as { id: string };
    await invoke("archive_document", { documentId: archived.id });
    await expect(
      invoke("get_context_package", { input: baseInput([archived.id]) }),
    ).rejects.toThrow(/archived/);
  });

  it("warns above 2000 tokens and rejects scopes above 12000 tokens", async () => {
    const workspace = (await invoke("get_workspace")) as WorkspaceSnapshot;
    const first = workspace.documents[0]!;
    let loaded = (await invoke("load_document", {
      documentId: first.id,
    })) as DocumentContent;
    await invoke("commit_revision", {
      input: {
        documentId: first.id,
        contentJson: paragraphContent(["a".repeat(10_000)]),
        baseRevisionId: loaded.revisionId,
        reason: "manual",
      },
    });
    const warning = (await invoke("get_context_package", {
      input: baseInput([first.id]),
    })) as ContextPackage;
    expect(warning.estimatedTokens).toBe(2_500);
    expect(warning.budgetStatus).toBe("warning");
    expect(warning.warnings).toEqual([
      "This preview is large: about 2500 tokens. Check the target model's context limit before sending.",
    ]);

    loaded = (await invoke("load_document", {
      documentId: first.id,
    })) as DocumentContent;
    await invoke("commit_revision", {
      input: {
        documentId: first.id,
        contentJson: paragraphContent(["a".repeat(50_000)]),
        baseRevisionId: loaded.revisionId,
        reason: "manual",
      },
    });
    await expect(invoke("get_context_package", { input: baseInput([first.id]) })).rejects.toThrow(
      /too large: about 12500 tokens\. The preview limit is 12000 tokens/,
    );
  });
});
