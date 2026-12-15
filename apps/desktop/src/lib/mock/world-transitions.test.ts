import { describe, expect, it } from "vitest";
import type {
  DocumentSummary,
  EntityEvidence,
  RevisionSummary,
  SaveWorldTransitionInput,
} from "@writer-copilot/contracts";
import type { KnowledgeEvidenceBuilder, MockKnowledgeEvidence } from "@/lib/mock/knowledge";
import {
  archiveMockWorldTransition,
  linkMockWorldTransitionEvidence,
  listMockWorldTransitions,
  reviewMockWorldTransition,
  saveMockWorldTransition,
  unlinkMockWorldTransitionEvidence,
  type WorldTransitionProject,
} from "@/lib/mock/world-transitions";

function blockJson(text: string): string {
  return JSON.stringify({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  });
}

function makeProject(): WorldTransitionProject {
  const document = {
    id: "doc-1",
    bookId: "book-1",
    parentId: null,
    kind: "chapter",
    title: "One",
    position: 0,
    wordCount: 7,
    updatedAt: "2026-01-01T00:00:00.000Z",
  } as unknown as DocumentSummary;
  const revision = {
    id: "rev-1",
    documentId: "doc-1",
    revisionNumber: 1,
    wordCount: 7,
    reason: "manual",
    contentHash: "hash",
    createdAt: "2026-01-01T00:00:00.000Z",
    isCurrent: true,
  } as unknown as RevisionSummary;
  return {
    documents: [document],
    revisions: { "doc-1": [revision] },
    revisionContent: { "rev-1": blockJson("The harbour guild keeps the coast road.") },
    entities: [
      { id: "harbour", kind: "location", name: "Harbour", status: "active" },
      { id: "guild", kind: "organization", name: "Harbour Guild", status: "active" },
      { id: "mara", kind: "character", name: "Mara", status: "active" },
      { id: "old", kind: "location", name: "Old harbour", status: "archived" },
    ],
    narrativeFrames: [
      { id: "frame-1", label: "Outer frame", archivedAt: null },
      { id: "frame-old", label: "Archived frame", archivedAt: "2026-01-01T00:00:00.000Z" },
    ],
    narrativeTimelines: [
      { id: "timeline-1", label: "Main line", archivedAt: null },
      { id: "timeline-old", label: "Old line", archivedAt: "2026-01-01T00:00:00.000Z" },
    ],
    events: [
      { id: "event-1", title: "The storm", archivedAt: null },
      { id: "event-old", title: "Old storm", archivedAt: "2026-01-01T00:00:00.000Z" },
    ],
    worldTransitions: [],
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

const buildEvidence: KnowledgeEvidenceBuilder = (entry: MockKnowledgeEvidence): EntityEvidence => ({
  id: entry.id,
  documentId: entry.documentId,
  documentTitle: "One",
  revisionId: entry.revisionId,
  revisionNumber: 1,
  blockIndex: entry.blockIndex,
  blockId: `block-${entry.blockIndex}`,
  excerpt: entry.excerpt,
  charStart: entry.charStart,
  charEnd: entry.charEnd,
  status: "current",
  staleReason: null,
  isCurrentRevision: true,
  createdAt: entry.createdAt,
});

function transitionInput(
  overrides: Partial<SaveWorldTransitionInput> = {},
): SaveWorldTransitionInput {
  return {
    transitionId: null,
    affectedEntityId: "harbour",
    eventId: "event-1",
    frameId: "frame-1",
    timelineId: "timeline-1",
    priorState: "The harbour is open.",
    newState: "The harbour is closed.",
    timing: "immediate",
    consequenceCategory: "economic",
    directness: "direct",
    basis: "explicit",
    certainty: "certain",
    validFrom: null,
    validTo: null,
    ...overrides,
  };
}

describe("world transition mock parity", () => {
  it("lists immediate and delayed consequences in deterministic historical order", () => {
    const project = makeProject();
    const early = saveMockWorldTransition(
      project,
      transitionInput({
        validFrom: "2024-01-10",
        timing: "delayed",
      }),
      buildEvidence,
    );
    const late = saveMockWorldTransition(
      project,
      transitionInput({
        validFrom: "2024-02-01",
        timing: "immediate",
      }),
      buildEvidence,
    );
    const undatedDelayed = saveMockWorldTransition(
      project,
      transitionInput({
        priorState: "Closed.",
        newState: "Reopened.",
        timing: "delayed",
      }),
      buildEvidence,
    );
    const undatedImmediate = saveMockWorldTransition(
      project,
      transitionInput({
        priorState: "Storm warning.",
        newState: "Closed.",
        timing: "immediate",
      }),
      buildEvidence,
    );
    const organization = saveMockWorldTransition(
      project,
      transitionInput({
        affectedEntityId: "guild",
        validFrom: "2024-03-01",
        consequenceCategory: "institutional",
        basis: "hypothesis",
        certainty: "speculative",
      }),
      buildEvidence,
    );
    expect(early.eventTitle).toBe("The storm");
    expect(early.timelineLabel).toBe("Main line");
    expect(organization.affectedEntityKind).toBe("organization");

    const byEvent = listMockWorldTransitions(project, null, "event-1", buildEvidence);
    expect(byEvent.map((entry) => entry.id)).toEqual([
      early.id,
      late.id,
      organization.id,
      undatedImmediate.id,
      undatedDelayed.id,
    ]);
    const byLocation = listMockWorldTransitions(project, "harbour", null, buildEvidence);
    expect(byLocation).toHaveLength(4);
    expect(byLocation.every((entry) => entry.affectedEntityName === "Harbour")).toBe(true);
    const byBoth = listMockWorldTransitions(project, "guild", "event-1", buildEvidence);
    expect(byBoth.map((entry) => entry.id)).toEqual([organization.id]);

    expect(() => listMockWorldTransitions(project, null, null, buildEvidence)).toThrow();
    expect(() => listMockWorldTransitions(project, "mara", null, buildEvidence)).toThrow();
    expect(listMockWorldTransitions(project, "old", null, buildEvidence)).toBeInstanceOf(Array);
    expect(listMockWorldTransitions(project, null, "event-old", buildEvidence)).toBeInstanceOf(
      Array,
    );
    expect(() => listMockWorldTransitions(project, "missing", null, buildEvidence)).toThrow();
    expect(() => listMockWorldTransitions(project, null, "event-missing", buildEvidence)).toThrow();
  });

  it("validates targets and text, resets review on edit, and locks superseded or archived rows", () => {
    const project = makeProject();
    const invalid = [
      transitionInput({ priorState: "   " }),
      transitionInput({ newState: "bad\u0007state" }),
      transitionInput({ newState: "x".repeat(4001) }),
      transitionInput({ validTo: "x".repeat(201) }),
      transitionInput({ affectedEntityId: "mara" }),
      transitionInput({ affectedEntityId: "old" }),
      transitionInput({ eventId: "event-old" }),
      transitionInput({ frameId: "frame-old" }),
      transitionInput({ timelineId: "timeline-old" }),
    ];
    for (const input of invalid) {
      expect(() => saveMockWorldTransition(project, input, buildEvidence)).toThrow();
    }

    const created = saveMockWorldTransition(
      project,
      transitionInput({ validFrom: " 2024-03-01 ", validTo: "2024-04-01" }),
      buildEvidence,
    );
    expect(created.validFrom).toBe("2024-03-01");
    expect(created.reviewStatus).toBe("unreviewed");

    const confirmed = reviewMockWorldTransition(
      project,
      { transitionId: created.id, status: "confirmed", note: "  Approved.  " },
      buildEvidence,
    );
    expect(confirmed.reviewStatus).toBe("confirmed");
    expect(confirmed.reviewNote).toBe("Approved.");
    expect(confirmed.reviewedAt).not.toBeNull();

    const edited = saveMockWorldTransition(
      project,
      transitionInput({
        transitionId: created.id,
        newState: "Closed for a week.",
        timing: "delayed",
        certainty: "possible",
      }),
      buildEvidence,
    );
    expect(edited.newState).toBe("Closed for a week.");
    expect(edited.reviewStatus).toBe("unreviewed");
    expect(edited.reviewNote).toBe("");
    expect(edited.reviewedAt).toBeNull();

    reviewMockWorldTransition(
      project,
      { transitionId: created.id, status: "superseded", note: null },
      buildEvidence,
    );
    expect(() =>
      saveMockWorldTransition(
        project,
        transitionInput({ transitionId: created.id }),
        buildEvidence,
      ),
    ).toThrow();
    expect(() =>
      reviewMockWorldTransition(
        project,
        { transitionId: created.id, status: "confirmed", note: null },
        buildEvidence,
      ),
    ).toThrow();
    expect(() =>
      linkMockWorldTransitionEvidence(
        project,
        {
          transitionId: created.id,
          documentId: "doc-1",
          revisionId: "rev-1",
          blockIndex: 0,
          charStart: null,
          charEnd: null,
        },
        buildEvidence,
      ),
    ).toThrow();

    expect(archiveMockWorldTransition(project, created.id)).toBeNull();
    expect(() => archiveMockWorldTransition(project, created.id)).toThrow();
    expect(() =>
      reviewMockWorldTransition(
        project,
        { transitionId: created.id, status: "confirmed", note: null },
        buildEvidence,
      ),
    ).toThrow();
    expect(listMockWorldTransitions(project, "harbour", null, buildEvidence)).toEqual([]);
  });

  it("links, rejects duplicates, unlinks, and keeps stale evidence readable", () => {
    const project = makeProject();
    const first = saveMockWorldTransition(project, transitionInput(), buildEvidence);
    const second = saveMockWorldTransition(
      project,
      transitionInput({ priorState: "Closed.", newState: "Reopened." }),
      buildEvidence,
    );
    const linked = linkMockWorldTransitionEvidence(
      project,
      {
        transitionId: first.id,
        documentId: "doc-1",
        revisionId: "rev-1",
        blockIndex: 0,
        charStart: 4,
        charEnd: 11,
      },
      buildEvidence,
    );
    expect(linked.evidence).toHaveLength(1);
    expect(linked.evidence[0].excerpt).toBe("harbour");
    expect(() =>
      linkMockWorldTransitionEvidence(
        project,
        {
          transitionId: first.id,
          documentId: "doc-1",
          revisionId: "rev-1",
          blockIndex: 0,
          charStart: 4,
          charEnd: 11,
        },
        buildEvidence,
      ),
    ).toThrow();
    const other = linkMockWorldTransitionEvidence(
      project,
      {
        transitionId: second.id,
        documentId: "doc-1",
        revisionId: "rev-1",
        blockIndex: 0,
        charStart: 4,
        charEnd: 11,
      },
      buildEvidence,
    );
    expect(other.evidence).toHaveLength(1);
    const evidenceId = linked.evidence[0].id;
    const unlinked = unlinkMockWorldTransitionEvidence(
      project,
      first.id,
      evidenceId,
      buildEvidence,
    );
    expect(unlinked.evidence).toEqual([]);
    expect(() =>
      unlinkMockWorldTransitionEvidence(project, first.id, evidenceId, buildEvidence),
    ).toThrow();

    linkMockWorldTransitionEvidence(
      project,
      {
        transitionId: first.id,
        documentId: "doc-1",
        revisionId: "rev-1",
        blockIndex: 0,
        charStart: null,
        charEnd: null,
      },
      buildEvidence,
    );
    project.revisions["doc-1"].unshift({
      ...project.revisions["doc-1"][0],
      id: "rev-2",
      revisionNumber: 2,
    } as RevisionSummary);
    const staleBuilder: KnowledgeEvidenceBuilder = (entry) => ({
      ...buildEvidence(entry),
      status: entry.revisionId === "rev-1" ? "stale" : "current",
      staleReason: entry.revisionId === "rev-1" ? "The document has a newer revision." : null,
      isCurrentRevision: false,
    });
    const stale = listMockWorldTransitions(project, "harbour", null, staleBuilder).find(
      (entry) => entry.id === first.id,
    );
    expect(stale?.evidence).toHaveLength(1);
    expect(stale?.evidence[0].status).toBe("stale");
    expect(stale?.evidence[0].revisionId).toBe("rev-1");
  });
});
