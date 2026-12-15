import { describe, expect, it } from "vitest";
import type { ListSceneEventProposalsInput } from "@writer-copilot/contracts";
import {
  listMockProposals,
  resolveMockProposal,
  scanMockProposals,
  type ExtractionProject,
} from "@/lib/mock/scene-extraction";

function document(content: unknown) {
  return JSON.stringify({ type: "doc", content });
}

function paragraph(text: string) {
  return { type: "paragraph", content: text ? [{ type: "text", text }] : [] };
}

function heading(text: string) {
  return { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text }] };
}

function project(content: unknown): ExtractionProject {
  const timestamp = new Date().toISOString();
  return {
    documents: [
      {
        id: "doc-1",
        bookId: "book-1",
        parentId: null,
        kind: "chapter",
        title: "The harbour",
        position: 0,
        wordCount: 20,
        updatedAt: timestamp,
      },
    ],
    archived: [],
    revisions: {
      "doc-1": [
        {
          id: "rev-1",
          documentId: "doc-1",
          revisionNumber: 1,
          wordCount: 20,
          reason: "manual",
          contentHash: "hash",
          createdAt: timestamp,
          isCurrent: true,
        },
      ],
    },
    revisionContent: { "rev-1": document(content) },
    narrativeFrames: [
      {
        id: "frame-1",
        parentId: null,
        label: "Present",
        kind: "objective",
        description: "",
        sortOrder: 0,
        isDefault: true,
        createdAt: timestamp,
        updatedAt: timestamp,
        archivedAt: null,
      },
    ],
    scenes: [],
    events: [],
    sceneProposals: [],
    eventProposals: [],
  };
}

function list(projectValue: ExtractionProject, input: Partial<ListSceneEventProposalsInput> = {}) {
  return listMockProposals(projectValue, {
    kind: null,
    status: null,
    documentId: null,
    limit: 50,
    offset: 0,
    ...input,
  });
}

describe("mock scene and event extraction", () => {
  it("derives scenes from headings and events from a temporal cue", () => {
    const value = project([
      heading("The road"),
      paragraph("At dawn, Mara arrived at the harbour."),
      paragraph("***"),
      paragraph("The gulls went quiet."),
    ]);

    const scan = scanMockProposals(value);
    expect(scan.documentsScanned).toBe(1);
    expect(scan.sceneProposalsCreated).toBe(2);
    expect(scan.eventProposalsCreated).toBe(1);
    expect(list(value).total).toBe(3);
    const event = list(value, { kind: "event" }).items[0]!;
    expect(event.charStart).toBe(0);
    expect(event.explanation).toContain("dawn");
    expect(event.explanation).toContain("arrived");
  });

  it("preserves reviewed proposals and removes stale unreviewed ones", () => {
    const value = project([paragraph("At dawn, Mara arrived at the harbour.")]);
    scanMockProposals(value);
    const proposal = list(value, { kind: "event" }).items[0]!;

    resolveMockProposal(value, "event", {
      proposalId: proposal.id,
      action: "confirm",
      title: "Mara arrives",
      summary: null,
      frameId: null,
      note: null,
    });
    expect(value.events).toHaveLength(1);
    expect(value.events[0]?.evidence[0]?.charStart).toBe(0);
    expect(value.events[0]?.evidence[0]?.excerpt).toBe("At dawn, Mara arrived at the harbour.");

    value.revisionContent["rev-1"] = document([paragraph("Nothing happens now.")]);
    scanMockProposals(value);
    expect(value.events).toHaveLength(1);
    expect(value.eventProposals[0]?.status).toBe("confirmed");
    expect(list(value, { kind: "event", status: "unreviewed" }).total).toBe(0);
    expect(list(value, { kind: "scene", status: "unreviewed" }).total).toBe(1);
  });

  it("makes rejection final", () => {
    const value = project([paragraph("At dawn, Mara arrived at the harbour.")]);
    scanMockProposals(value);
    const proposal = list(value, { kind: "event" }).items[0]!;
    resolveMockProposal(value, "event", {
      proposalId: proposal.id,
      action: "reject",
      title: null,
      summary: null,
      frameId: null,
      note: "Not a turning point.",
    });
    expect(() =>
      resolveMockProposal(value, "event", {
        proposalId: proposal.id,
        action: "confirm",
        title: null,
        summary: null,
        frameId: null,
        note: null,
      }),
    ).toThrow("already been reviewed");
  });
});
