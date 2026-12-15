import { describe, expect, it, vi } from "vitest";
import type {
  CharacterKnowledge,
  DocumentSummary,
  EntityEvidence,
  ReaderReveal,
  RevisionSummary,
  SaveCharacterKnowledgeInput,
  SaveReaderRevealInput,
} from "@writer-copilot/contracts";
import {
  archiveMockCharacterKnowledge,
  archiveMockReaderReveal,
  linkMockCharacterKnowledgeEvidence,
  listMockCharacterKnowledge,
  listMockReaderReveals,
  normalizeMockClaim,
  reviewMockCharacterKnowledge,
  saveMockCharacterKnowledge,
  saveMockReaderReveal,
  unlinkMockCharacterKnowledgeEvidence,
  type KnowledgeEvidenceBuilder,
  type KnowledgeProject,
  type MockKnowledgeEvidence,
} from "@/lib/mock/knowledge";

function blockJson(text: string): string {
  return JSON.stringify({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  });
}

function makeProject(): KnowledgeProject {
  const document = (id: string, title: string, position: number): DocumentSummary =>
    ({
      id,
      bookId: "book-1",
      parentId: null,
      kind: "chapter",
      title,
      position,
      wordCount: 7,
      updatedAt: "2026-01-01T00:00:00.000Z",
    }) as unknown as DocumentSummary;
  const revision = (documentId: string, id: string, number: number): RevisionSummary =>
    ({
      id,
      documentId,
      revisionNumber: number,
      wordCount: 7,
      reason: "manual",
      contentHash: "hash",
      createdAt: "2026-01-01T00:00:00.000Z",
      isCurrent: true,
    }) as unknown as RevisionSummary;
  return {
    documents: [document("doc-1", "One", 0), document("doc-2", "Two", 1)],
    revisions: {
      "doc-1": [revision("doc-1", "rev-1", 1)],
      "doc-2": [revision("doc-2", "rev-2", 1)],
    },
    revisionContent: {
      "rev-1": blockJson("The harbour guild keeps the coast road."),
      "rev-2": blockJson("The tide turns before dawn."),
    },
    entities: [
      { id: "mara", kind: "character", name: "Mara", status: "active" },
      { id: "anna", kind: "character", name: "Anna", status: "active" },
      { id: "harbour", kind: "location", name: "The harbour", status: "active" },
      { id: "old", kind: "character", name: "Old Mara", status: "archived" },
    ],
    narrativeFrames: [
      { id: "frame-1", label: "Outer frame", archivedAt: null },
      { id: "frame-2", label: "Legend", archivedAt: null },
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
    characterKnowledge: [],
    readerReveals: [],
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

function knowledgeInput(
  overrides: Partial<SaveCharacterKnowledgeInput> = {},
): SaveCharacterKnowledgeInput {
  return {
    knowledgeId: null,
    entityId: "mara",
    claim: "Mara knows the gate.",
    stance: "knows",
    accuracy: "accurate",
    frameId: "frame-1",
    timelineId: "timeline-1",
    eventId: null,
    timeLabel: "Morning",
    validFrom: null,
    validTo: null,
    ...overrides,
  };
}

function revealInput(overrides: Partial<SaveReaderRevealInput> = {}): SaveReaderRevealInput {
  return {
    revealId: null,
    claim: "Mara knows the gate.",
    documentId: "doc-1",
    revisionId: "rev-1",
    blockIndex: 0,
    charStart: null,
    charEnd: null,
    ...overrides,
  };
}

describe("mock character knowledge and reader reveals", () => {
  it("orders knowledge by valid time and matches reveals by exact normalized claim", () => {
    const project = makeProject();
    const early = saveMockCharacterKnowledge(
      project,
      knowledgeInput({ claim: "  Mara   KNOWS the gate!  ", validFrom: "2024-01-10" }),
      buildEvidence,
    );
    const later = saveMockCharacterKnowledge(
      project,
      knowledgeInput({
        claim: "Mara knows the gate!",
        stance: "believes",
        accuracy: "unknown",
        validFrom: "2024-02-01",
      }),
      buildEvidence,
    );
    const wrongPunctuation = saveMockCharacterKnowledge(
      project,
      knowledgeInput({ claim: "Mara knows the gate" }),
      buildEvidence,
    );
    const secondDocumentReveal = saveMockReaderReveal(
      project,
      revealInput({
        claim: "mara knows   THE gate!",
        documentId: "doc-2",
        revisionId: "rev-2",
      }),
    );
    const firstDocumentReveal = saveMockReaderReveal(
      project,
      revealInput({ claim: "Mara knows the gate!" }),
    );
    const unmatchedReveal = saveMockReaderReveal(
      project,
      revealInput({ claim: "Mara knows another gate.", documentId: "doc-2", revisionId: "rev-2" }),
    );

    expect(early.claim).toBe("Mara   KNOWS the gate!");
    expect(early.normalizedClaim).toBe("mara knows the gate!");
    expect(early.frameLabel).toBe("Outer frame");
    expect(early.timelineLabel).toBe("Main line");
    const listed = listMockCharacterKnowledge(project, "mara", buildEvidence);
    expect(listed.map((entry) => entry.id)).toEqual([early.id, later.id, wrongPunctuation.id]);
    expect(listed[0]?.matchingReveals.map((entry) => entry.id)).toEqual([
      firstDocumentReveal.id,
      secondDocumentReveal.id,
    ]);
    expect(listed[2]?.matchingReveals).toHaveLength(0);

    const reveals = listMockReaderReveals(project);
    expect(reveals.map((entry) => entry.id)).toEqual([
      firstDocumentReveal.id,
      secondDocumentReveal.id,
      unmatchedReveal.id,
    ]);
    expect(reveals[0]?.status).toBe("current");
    expect(reveals[0]?.excerpt).toBe("The harbour guild keeps the coast road.");
    expect(reveals[0]?.matchingKnowledge.map((entry) => entry.id).sort()).toEqual(
      [early.id, later.id].sort(),
    );
    expect(reveals[2]?.matchingKnowledge).toHaveLength(0);
    expect(normalizeMockClaim("  A\tB  ")).toBe("a b");
  });

  it("resets review on save and locks superseded and archived records", () => {
    const project = makeProject();
    const created = saveMockCharacterKnowledge(project, knowledgeInput(), buildEvidence);
    expect(created.reviewStatus).toBe("unreviewed");
    const reviewed = reviewMockCharacterKnowledge(
      project,
      { knowledgeId: created.id, status: "confirmed", note: "Checked." },
      buildEvidence,
    );
    expect(reviewed.reviewStatus).toBe("confirmed");
    expect(reviewed.reviewNote).toBe("Checked.");
    expect(reviewed.reviewedAt).not.toBeNull();

    const edited = saveMockCharacterKnowledge(
      project,
      knowledgeInput({ knowledgeId: created.id, stance: "suspects", claim: "Changed claim." }),
      buildEvidence,
    );
    expect(edited.reviewStatus).toBe("unreviewed");
    expect(edited.reviewNote).toBe("");
    expect(edited.reviewedAt).toBeNull();

    reviewMockCharacterKnowledge(
      project,
      { knowledgeId: created.id, status: "superseded", note: "Replaced." },
      buildEvidence,
    );
    expect(() =>
      saveMockCharacterKnowledge(
        project,
        knowledgeInput({ knowledgeId: created.id, claim: "Again." }),
        buildEvidence,
      ),
    ).toThrow(/superseded knowledge record cannot be changed/);
    expect(() =>
      reviewMockCharacterKnowledge(
        project,
        { knowledgeId: created.id, status: "confirmed", note: null },
        buildEvidence,
      ),
    ).toThrow(/superseded knowledge record cannot be changed/);
    expect(() =>
      linkMockCharacterKnowledgeEvidence(
        project,
        {
          knowledgeId: created.id,
          documentId: "doc-1",
          revisionId: "rev-1",
          blockIndex: 0,
          charStart: null,
          charEnd: null,
        },
        buildEvidence,
      ),
    ).toThrow(/superseded knowledge record cannot be changed/);

    const archived = saveMockCharacterKnowledge(
      project,
      knowledgeInput({ claim: "Archived claim." }),
      buildEvidence,
    );
    archiveMockCharacterKnowledge(project, archived.id);
    expect(
      listMockCharacterKnowledge(project, "mara", buildEvidence).map((entry) => entry.id),
    ).toEqual([created.id]);
    expect(() =>
      saveMockCharacterKnowledge(
        project,
        knowledgeInput({ knowledgeId: archived.id, claim: "Edit archive." }),
        buildEvidence,
      ),
    ).toThrow(/archived knowledge record cannot be changed/);
    expect(() =>
      reviewMockCharacterKnowledge(
        project,
        { knowledgeId: archived.id, status: "confirmed", note: null },
        buildEvidence,
      ),
    ).toThrow(/archived knowledge record cannot be changed/);
    expect(() => archiveMockCharacterKnowledge(project, archived.id)).toThrow(
      /no longer exists in this project/,
    );
  });

  it("keeps conflicts visible and lets the author resolve them individually", () => {
    const project = makeProject();
    const accurate = saveMockCharacterKnowledge(
      project,
      knowledgeInput({ claim: "The gate is open.", stance: "knows", accuracy: "accurate" }),
      buildEvidence,
    );
    const inaccurate = saveMockCharacterKnowledge(
      project,
      knowledgeInput({ claim: "The gate is open.", stance: "knows", accuracy: "inaccurate" }),
      buildEvidence,
    );
    const misunderstands = saveMockCharacterKnowledge(
      project,
      knowledgeInput({
        claim: "The gate is open.",
        stance: "misunderstands",
        accuracy: "unknown",
      }),
      buildEvidence,
    );
    const otherTimeline = saveMockCharacterKnowledge(
      project,
      knowledgeInput({ claim: "The gate is open.", timelineId: null }),
      buildEvidence,
    );
    const otherFrame = saveMockCharacterKnowledge(
      project,
      knowledgeInput({ claim: "The gate is open.", frameId: "frame-2" }),
      buildEvidence,
    );
    const otherClaim = saveMockCharacterKnowledge(
      project,
      knowledgeInput({ claim: "The gate is open!", stance: "misunderstands" }),
      buildEvidence,
    );

    let listed = listMockCharacterKnowledge(project, "mara", buildEvidence);
    const byId = (id: string) => listed.find((entry) => entry.id === id)!;
    expect(byId(accurate.id).conflictIds).toEqual([inaccurate.id, misunderstands.id].sort());
    expect(byId(inaccurate.id).conflictIds).toHaveLength(2);
    expect(byId(misunderstands.id).conflictIds).toHaveLength(2);
    expect(byId(otherTimeline.id).conflictIds).toEqual([]);
    expect(byId(otherFrame.id).conflictIds).toEqual([]);
    expect(byId(otherClaim.id).conflictIds).toEqual([]);

    const rejected = reviewMockCharacterKnowledge(
      project,
      { knowledgeId: inaccurate.id, status: "rejected", note: "Wrong reading." },
      buildEvidence,
    );
    expect(rejected.conflictIds).toEqual([]);
    listed = listMockCharacterKnowledge(project, "mara", buildEvidence);
    expect(listed.find((entry) => entry.id === accurate.id)?.conflictIds).toEqual([
      misunderstands.id,
    ]);

    reviewMockCharacterKnowledge(
      project,
      { knowledgeId: misunderstands.id, status: "superseded", note: null },
      buildEvidence,
    );
    listed = listMockCharacterKnowledge(project, "mara", buildEvidence);
    expect(listed.find((entry) => entry.id === accurate.id)?.conflictIds).toEqual([]);
    expect(listed.some((entry) => entry.id === inaccurate.id)).toBe(true);
    expect(listed.some((entry) => entry.id === misunderstands.id)).toBe(true);
  });

  it("shows stale reveals with preserved excerpts and never re-anchors silently", () => {
    const project = makeProject();
    const knowledge = saveMockCharacterKnowledge(
      project,
      knowledgeInput({ claim: "The tide turns." }),
      buildEvidence,
    );
    const reveal = saveMockReaderReveal(project, revealInput({ claim: "The tide turns." }));
    expect(reveal.status).toBe("current");

    project.revisions["doc-1"]?.unshift({
      ...(project.revisions["doc-1"]?.[0] as RevisionSummary),
      id: "rev-new",
      revisionNumber: 2,
    });
    project.revisionContent["rev-new"] = blockJson(
      "The harbour guild keeps the coast road at dusk.",
    );
    let reveals = listMockReaderReveals(project);
    expect(reveals).toHaveLength(1);
    expect(reveals[0]).toMatchObject({
      id: reveal.id,
      status: "stale",
      staleReason: "The document has a newer revision.",
      excerpt: "The harbour guild keeps the coast road.",
      revisionId: "rev-1",
      isCurrentRevision: false,
    });
    let knowledgeList = listMockCharacterKnowledge(project, "mara", buildEvidence);
    expect(knowledgeList[0]?.matchingReveals[0]?.status).toBe("stale");
    expect(knowledgeList[0]?.matchingReveals[0]?.revisionId).toBe("rev-1");

    const edited = saveMockReaderReveal(
      project,
      revealInput({
        revealId: reveal.id,
        claim: "The tide turns.",
        revisionId: "rev-new",
      }),
    );
    expect(edited.status).toBe("current");
    expect(edited.revisionId).toBe("rev-new");
    expect(edited.excerpt).toBe("The harbour guild keeps the coast road at dusk.");

    archiveMockReaderReveal(project, reveal.id);
    reveals = listMockReaderReveals(project);
    expect(reveals).toHaveLength(0);
    knowledgeList = listMockCharacterKnowledge(project, "mara", buildEvidence);
    expect(knowledgeList[0]?.id).toBe(knowledge.id);
    expect(knowledgeList[0]?.matchingReveals).toEqual([]);
    expect(() =>
      saveMockReaderReveal(project, revealInput({ revealId: reveal.id, revisionId: "rev-new" })),
    ).toThrow(/archived reader reveal cannot be changed/);
    expect(() => archiveMockReaderReveal(project, reveal.id)).toThrow(
      /no longer exists in this project/,
    );
  });

  it("validates ownership, targets, claims, and reveal anchors", () => {
    const project = makeProject();
    expect(() =>
      saveMockCharacterKnowledge(project, knowledgeInput({ entityId: "harbour" }), buildEvidence),
    ).toThrow(/belongs only to characters/);
    expect(() =>
      saveMockCharacterKnowledge(project, knowledgeInput({ entityId: "old" }), buildEvidence),
    ).toThrow(/Choose an active character/);
    expect(() =>
      saveMockCharacterKnowledge(project, knowledgeInput({ claim: "   " }), buildEvidence),
    ).toThrow(/Enter a claim before saving/);
    expect(() =>
      saveMockCharacterKnowledge(
        project,
        knowledgeInput({ claim: "x".repeat(4_001) }),
        buildEvidence,
      ),
    ).toThrow(/4000 characters or fewer/);
    expect(() =>
      saveMockCharacterKnowledge(
        project,
        knowledgeInput({ claim: "bad\u0007claim" }),
        buildEvidence,
      ),
    ).toThrow(/control characters/);
    expect(() =>
      saveMockCharacterKnowledge(project, knowledgeInput({ frameId: "frame-old" }), buildEvidence),
    ).toThrow(/active narrative frame/);
    expect(() =>
      saveMockCharacterKnowledge(
        project,
        knowledgeInput({ timelineId: "timeline-old" }),
        buildEvidence,
      ),
    ).toThrow(/active narrative timeline/);
    expect(() =>
      saveMockCharacterKnowledge(project, knowledgeInput({ eventId: "event-old" }), buildEvidence),
    ).toThrow(/active event/);
    expect(() =>
      saveMockCharacterKnowledge(
        project,
        knowledgeInput({ validFrom: "x".repeat(201) }),
        buildEvidence,
      ),
    ).toThrow(/Valid from must be 200 characters or fewer/);

    const created = saveMockCharacterKnowledge(project, knowledgeInput(), buildEvidence);
    expect(() =>
      saveMockCharacterKnowledge(
        project,
        knowledgeInput({ entityId: "anna", knowledgeId: created.id, claim: "Stolen." }),
        buildEvidence,
      ),
    ).toThrow(/no longer exists in this project/);
    expect(() =>
      reviewMockCharacterKnowledge(
        project,
        { knowledgeId: "missing", status: "confirmed", note: null },
        buildEvidence,
      ),
    ).toThrow(/no longer exists in this project/);
    expect(() =>
      reviewMockCharacterKnowledge(
        project,
        { knowledgeId: created.id, status: "confirmed", note: "x".repeat(1_001) },
        buildEvidence,
      ),
    ).toThrow(/1000 characters or fewer/);

    expect(() => saveMockReaderReveal(project, revealInput({ claim: "  " }))).toThrow(
      /Enter a claim before saving/,
    );
    expect(() => saveMockReaderReveal(project, revealInput({ claim: "x".repeat(4_001) }))).toThrow(
      /4000 characters or fewer/,
    );
    expect(() => saveMockReaderReveal(project, revealInput({ documentId: "missing" }))).toThrow(
      /active document/,
    );
    expect(() => saveMockReaderReveal(project, revealInput({ revisionId: "missing" }))).toThrow(
      /committed revision/,
    );
    expect(() => saveMockReaderReveal(project, revealInput({ blockIndex: 9 }))).toThrow(
      /source block no longer exists/,
    );
    expect(() =>
      saveMockReaderReveal(project, revealInput({ charStart: 50, charEnd: 60 })),
    ).toThrow(/outside the selected block/);
    expect(() => saveMockReaderReveal(project, revealInput({ charStart: 4, charEnd: 4 }))).toThrow(
      /evidence range is empty/,
    );
  });

  it("rejects duplicate evidence and cleans up unlinked evidence without touching other records", () => {
    const project = makeProject();
    const first = saveMockCharacterKnowledge(
      project,
      knowledgeInput({ claim: "First." }),
      buildEvidence,
    );
    const second = saveMockCharacterKnowledge(
      project,
      knowledgeInput({ claim: "Second." }),
      buildEvidence,
    );
    const link = {
      knowledgeId: first.id,
      documentId: "doc-1",
      revisionId: "rev-1",
      blockIndex: 0,
      charStart: 4,
      charEnd: 11,
    };
    const linked = linkMockCharacterKnowledgeEvidence(project, link, buildEvidence);
    expect(linked.evidence).toHaveLength(1);
    expect(linked.evidence[0]?.excerpt).toBe("harbour");
    expect(linked.evidence[0]?.status).toBe("current");
    expect(() => linkMockCharacterKnowledgeEvidence(project, link, buildEvidence)).toThrow(
      /already attached/,
    );
    expect(() =>
      linkMockCharacterKnowledgeEvidence(
        project,
        { ...link, knowledgeId: second.id, charStart: 50, charEnd: 60 },
        buildEvidence,
      ),
    ).toThrow(/outside the selected block/);

    // Two records may share an evidence reference; unlinking one must leave the other intact.
    const secondRecord = project.characterKnowledge.find((entry) => entry.id === second.id)!;
    const firstRecord = project.characterKnowledge.find((entry) => entry.id === first.id)!;
    const shared = firstRecord.evidence[0]!;
    secondRecord.evidence.push({ ...shared });
    const unlinkedFirst = unlinkMockCharacterKnowledgeEvidence(
      project,
      first.id,
      shared.id,
      buildEvidence,
    );
    expect(unlinkedFirst.evidence).toEqual([]);
    const stillLinked = listMockCharacterKnowledge(project, "mara", buildEvidence).find(
      (entry) => entry.id === second.id,
    );
    expect(stillLinked?.evidence).toHaveLength(1);
    expect(stillLinked?.evidence[0]?.id).toBe(shared.id);
    const unlinkedSecond = unlinkMockCharacterKnowledgeEvidence(
      project,
      second.id,
      shared.id,
      buildEvidence,
    );
    expect(unlinkedSecond.evidence).toEqual([]);
    expect(() =>
      unlinkMockCharacterKnowledgeEvidence(project, second.id, shared.id, buildEvidence),
    ).toThrow(/not linked/);
    expect(() =>
      linkMockCharacterKnowledgeEvidence(
        project,
        { ...link, knowledgeId: "missing" },
        buildEvidence,
      ),
    ).toThrow(/no longer exists in this project/);
  });
});

describe("mock backend knowledge commands", () => {
  it("routes knowledge and reveal commands through the browser bridge", async () => {
    vi.resetModules();
    localStorage.clear();
    const { mockInvoke } = await import("@/lib/mock/mock-backend");
    await mockInvoke("open_project", {
      path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
    });
    const entity = (await mockInvoke("create_entity", {
      input: { name: "Mara", kind: "character", description: null },
    })) as { id: string };
    const workspace = (await mockInvoke("get_workspace")) as {
      documents: Array<{ id: string }>;
    };
    const chapter = workspace.documents[0]!;
    const revisions = (await mockInvoke("list_revisions", {
      documentId: chapter.id,
    })) as RevisionSummary[];
    const revisionId = revisions[0]!.id;
    const structure = (await mockInvoke("get_narrative_structure")) as {
      defaultFrameId: string;
    };
    const knowledge = (await mockInvoke("save_character_knowledge", {
      input: knowledgeInput({
        entityId: entity.id,
        claim: "The tide turns.",
        frameId: structure.defaultFrameId,
        timelineId: null,
        eventId: null,
      }),
    })) as CharacterKnowledge;
    expect(knowledge.characterName).toBe("Mara");
    const reviewed = (await mockInvoke("review_character_knowledge", {
      input: { knowledgeId: knowledge.id, status: "confirmed", note: "Checked." },
    })) as CharacterKnowledge;
    expect(reviewed.reviewStatus).toBe("confirmed");
    const linked = (await mockInvoke("link_character_knowledge_evidence", {
      input: {
        knowledgeId: knowledge.id,
        documentId: chapter.id,
        revisionId,
        blockIndex: 0,
        charStart: null,
        charEnd: null,
      },
    })) as CharacterKnowledge;
    expect(linked.evidence).toHaveLength(1);
    const reveal = (await mockInvoke("save_reader_reveal", {
      input: {
        revealId: null,
        claim: "The tide turns.",
        documentId: chapter.id,
        revisionId,
        blockIndex: 0,
        charStart: null,
        charEnd: null,
      },
    })) as ReaderReveal;
    expect(reveal.matchingKnowledge).toHaveLength(1);
    const listed = (await mockInvoke("list_character_knowledge", {
      entityId: entity.id,
    })) as CharacterKnowledge[];
    expect(listed[0]?.matchingReveals[0]?.id).toBe(reveal.id);
    expect(await mockInvoke("list_reader_reveals")).toHaveLength(1);
    await mockInvoke("unlink_character_knowledge_evidence", {
      knowledgeId: knowledge.id,
      evidenceId: linked.evidence[0]!.id,
    });
    await mockInvoke("archive_reader_reveal", { revealId: reveal.id });
    await mockInvoke("archive_character_knowledge", { knowledgeId: knowledge.id });
    expect(await mockInvoke("list_reader_reveals")).toEqual([]);
    expect(await mockInvoke("list_character_knowledge", { entityId: entity.id })).toEqual([]);
  });
});
