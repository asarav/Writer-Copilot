import { describe, expect, it } from "vitest";
import type {
  DocumentSummary,
  EntityEvidence,
  RevisionSummary,
  SaveCharacterProfileInput,
  SaveCharacterStateInput,
} from "@writer-copilot/contracts";
import {
  archiveMockCharacterState,
  buildMockCharacterProfile,
  buildMockCharacterState,
  getMockCharacterProfile,
  linkMockCharacterProfileEvidence,
  linkMockCharacterStateEvidence,
  listMockCharacterStates,
  saveMockCharacterProfile,
  saveMockCharacterState,
  unlinkMockCharacterProfileEvidence,
  unlinkMockCharacterStateEvidence,
  type CharacterProject,
  type MockCharacterEvidence,
} from "@/lib/mock/characters";

function makeProject(): CharacterProject {
  return {
    documents: [{ id: "doc-1", title: "The Salt Road" } as unknown as DocumentSummary],
    revisions: {
      "doc-1": [{ id: "rev-1", revisionNumber: 1 } as unknown as RevisionSummary],
    },
    revisionContent: {
      "rev-1": JSON.stringify({
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "The harbour guild keeps the coast road." }],
          },
        ],
      }),
    },
    entities: [
      { id: "mara", kind: "character", name: "Mara", status: "active" },
      { id: "harbour", kind: "location", name: "The harbour", status: "active" },
      { id: "old", kind: "character", name: "Old Mara", status: "archived" },
    ],
    narrativeFrames: [{ id: "frame-1", label: "Outer frame", archivedAt: null }],
    narrativeTimelines: [{ id: "timeline-1", label: "Main line", archivedAt: null }],
    events: [{ id: "event-1", title: "The storm", archivedAt: null }],
    characterProfiles: [],
    characterStates: [],
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

function buildEvidence(entry: MockCharacterEvidence): EntityEvidence {
  return {
    id: entry.id,
    documentId: entry.documentId,
    documentTitle: "The Salt Road",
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
  };
}

function profileInput(entityId = "mara"): SaveCharacterProfileInput {
  return {
    entityId,
    summary: "  A watchful cartographer.  ",
    temperament: "Quiet under pressure.",
    valuesNotes: "Keeps her word.",
    motivations: "Find the boat.",
    fears: "Deep water.",
    strengths: "Patient.",
    weaknesses: "Stubborn.",
    behaviorPatterns: "Grows still before a decision.",
    speechProfile: "Short, exact sentences.",
    physicalExpression: "Steady hands.",
    socialBehavior: "Listens more than she speaks.",
  };
}

function stateInput(overrides: Partial<SaveCharacterStateInput> = {}): SaveCharacterStateInput {
  return {
    stateId: null,
    entityId: "mara",
    kind: "emotional",
    label: "Grieving",
    details: "Keeps to the stern.",
    frameId: "frame-1",
    timelineId: null,
    eventId: null,
    timeLabel: null,
    validFrom: null,
    validTo: null,
    ...overrides,
  };
}

describe("character mock handlers", () => {
  it("saves one profile per character, updates it, and validates entity and text rules", () => {
    const project = makeProject();
    expect(getMockCharacterProfile(project, "mara", buildEvidence)).toBeNull();

    const created = saveMockCharacterProfile(project, profileInput(), buildEvidence);
    expect(created).toMatchObject({
      entity: { id: "mara", name: "Mara", kind: "character" },
      summary: "A watchful cartographer.",
      temperament: "Quiet under pressure.",
      motivations: "Find the boat.",
      evidence: [],
    });
    expect(project.characterProfiles).toHaveLength(1);

    const updated = saveMockCharacterProfile(
      project,
      { ...profileInput(), summary: "A cartographer who came home.", fears: null },
      buildEvidence,
    );
    expect(updated.id).toBe(created.id);
    expect(updated.summary).toBe("A cartographer who came home.");
    expect(updated.fears).toBe("");
    expect(project.characterProfiles).toHaveLength(1);
    expect(getMockCharacterProfile(project, "mara", buildEvidence)?.summary).toBe(
      "A cartographer who came home.",
    );

    expect(() => saveMockCharacterProfile(project, profileInput("harbour"), buildEvidence)).toThrow(
      "Character profiles belong only to characters.",
    );
    expect(() => saveMockCharacterProfile(project, profileInput("old"), buildEvidence)).toThrow(
      "Choose an active character.",
    );
    expect(() => saveMockCharacterProfile(project, profileInput("missing"), buildEvidence)).toThrow(
      "That entity no longer exists in this project.",
    );
    expect(() =>
      saveMockCharacterProfile(
        project,
        { ...profileInput(), summary: "x".repeat(4_001) },
        buildEvidence,
      ),
    ).toThrow("The character summary must be 4000 characters or fewer.");
    expect(() =>
      saveMockCharacterProfile(project, { ...profileInput(), summary: "Bad\u0001" }, buildEvidence),
    ).toThrow("The character summary must not contain control characters.");
    expect(
      buildMockCharacterProfile(project, project.characterProfiles[0]!, buildEvidence).id,
    ).toBe(created.id);
  });

  it("lists states in time order, edits, archives, and validates targets", () => {
    const project = makeProject();
    const undated = saveMockCharacterState(
      project,
      stateInput({ label: "Lost at sea", details: null }),
      buildEvidence,
    );
    const later = saveMockCharacterState(
      project,
      stateInput({
        kind: "goal",
        label: "Sworn to return",
        details: "Find the boat.",
        timelineId: "timeline-1",
        eventId: "event-1",
        timeLabel: "Night",
        validFrom: "2024-03-01",
      }),
      buildEvidence,
    );
    const earlier = saveMockCharacterState(
      project,
      stateInput({ label: "At home", validFrom: "2024-01-01", validTo: "2024-02-01" }),
      buildEvidence,
    );

    expect(earlier).toMatchObject({
      frameId: "frame-1",
      frameLabel: "Outer frame",
      validFrom: "2024-01-01",
    });
    expect(later).toMatchObject({
      kind: "goal",
      timelineLabel: "Main line",
      eventTitle: "The storm",
      timeLabel: "Night",
    });
    const ordered = listMockCharacterStates(project, "mara", buildEvidence);
    expect(ordered.map((state) => state.label)).toEqual([
      "At home",
      "Sworn to return",
      "Lost at sea",
    ]);
    expect(ordered.map((state) => state.id)).toContain(undated.id);

    const edited = saveMockCharacterState(
      project,
      stateInput({
        stateId: later.id,
        kind: "goal",
        label: "Sworn to return",
        details: "Find the boat and name it.",
        validFrom: "2024-03-01",
      }),
      buildEvidence,
    );
    expect(edited.details).toBe("Find the boat and name it.");
    expect(edited.updatedAt >= later.updatedAt).toBe(true);

    expect(archiveMockCharacterState(project, earlier.id)).toBeNull();
    expect(
      listMockCharacterStates(project, "mara", buildEvidence).map((state) => state.id),
    ).not.toContain(earlier.id);
    expect(() =>
      saveMockCharacterState(
        project,
        stateInput({ stateId: earlier.id, label: "Rewrite" }),
        buildEvidence,
      ),
    ).toThrow("An archived character state cannot be edited.");
    expect(
      project.characterStates.find((state) => state.id === earlier.id)?.archivedAt,
    ).toBeTruthy();
    expect(() => archiveMockCharacterState(project, earlier.id)).toThrow(
      "That character state no longer exists in this project.",
    );

    expect(() =>
      saveMockCharacterState(project, stateInput({ kind: "bogus" as never }), buildEvidence),
    ).toThrow("Choose a valid character state kind.");
    expect(() =>
      saveMockCharacterState(project, stateInput({ label: "  " }), buildEvidence),
    ).toThrow("Give the character state a label.");
    expect(() =>
      saveMockCharacterState(project, stateInput({ frameId: "missing" }), buildEvidence),
    ).toThrow("Choose an active narrative frame.");
    expect(() =>
      saveMockCharacterState(project, stateInput({ timelineId: "missing" }), buildEvidence),
    ).toThrow("Choose an active narrative timeline.");
    expect(() =>
      saveMockCharacterState(project, stateInput({ eventId: "missing" }), buildEvidence),
    ).toThrow("Choose an active event.");
    expect(() =>
      saveMockCharacterState(
        project,
        stateInput({ stateId: undated.id, entityId: "harbour" }),
        buildEvidence,
      ),
    ).toThrow("Character profiles belong only to characters.");
    expect(
      buildMockCharacterState(project, project.characterStates[0]!, buildEvidence).frameLabel,
    ).toBe("Outer frame");
  });

  it("links profile and state evidence with duplicate rejection, validation, and unlink", () => {
    const project = makeProject();
    const profile = saveMockCharacterProfile(project, profileInput(), buildEvidence);
    const state = saveMockCharacterState(project, stateInput({ label: "Wounded" }), buildEvidence);

    const linkedProfile = linkMockCharacterProfileEvidence(
      project,
      {
        profileId: profile.id,
        documentId: "doc-1",
        revisionId: "rev-1",
        blockIndex: 0,
        charStart: 0,
        charEnd: 11,
      },
      buildEvidence,
    );
    expect(linkedProfile.evidence).toHaveLength(1);
    expect(linkedProfile.evidence[0]).toMatchObject({
      documentTitle: "The Salt Road",
      blockId: "block-0",
      excerpt: "The harbour",
      status: "current",
    });
    const evidenceId = linkedProfile.evidence[0]!.id;

    expect(() =>
      linkMockCharacterProfileEvidence(
        project,
        {
          profileId: profile.id,
          documentId: "doc-1",
          revisionId: "rev-1",
          blockIndex: 0,
          charStart: 0,
          charEnd: 11,
        },
        buildEvidence,
      ),
    ).toThrow("That source passage is already attached to this character profile.");

    const linkedState = linkMockCharacterStateEvidence(
      project,
      {
        stateId: state.id,
        documentId: "doc-1",
        revisionId: "rev-1",
        blockIndex: 0,
        charStart: null,
        charEnd: null,
      },
      buildEvidence,
    );
    expect(linkedState.evidence).toHaveLength(1);
    expect(linkedState.evidence[0]?.excerpt).toBe("The harbour guild keeps the coast road.");
    const stateEvidenceId = linkedState.evidence[0]!.id;

    expect(() =>
      linkMockCharacterStateEvidence(
        project,
        {
          stateId: state.id,
          documentId: "doc-1",
          revisionId: "rev-1",
          blockIndex: 0,
          charStart: null,
          charEnd: null,
        },
        buildEvidence,
      ),
    ).toThrow("That source passage is already attached to this character state.");

    expect(() =>
      linkMockCharacterProfileEvidence(
        project,
        {
          profileId: "missing",
          documentId: "doc-1",
          revisionId: "rev-1",
          blockIndex: 0,
          charStart: null,
          charEnd: null,
        },
        buildEvidence,
      ),
    ).toThrow("That character profile no longer exists in this project.");
    expect(() =>
      linkMockCharacterStateEvidence(
        project,
        {
          stateId: "missing",
          documentId: "doc-1",
          revisionId: "rev-1",
          blockIndex: 0,
          charStart: null,
          charEnd: null,
        },
        buildEvidence,
      ),
    ).toThrow("That character state no longer exists in this project.");

    expect(() =>
      linkMockCharacterProfileEvidence(
        project,
        {
          profileId: profile.id,
          documentId: "doc-1",
          revisionId: "rev-missing",
          blockIndex: 0,
          charStart: null,
          charEnd: null,
        },
        buildEvidence,
      ),
    ).toThrow("Choose a committed revision from this project.");
    expect(() =>
      linkMockCharacterProfileEvidence(
        project,
        {
          profileId: profile.id,
          documentId: "doc-1",
          revisionId: "rev-1",
          blockIndex: 9,
          charStart: null,
          charEnd: null,
        },
        buildEvidence,
      ),
    ).toThrow("The selected source block no longer exists.");
    expect(() =>
      linkMockCharacterProfileEvidence(
        project,
        {
          profileId: profile.id,
          documentId: "doc-1",
          revisionId: "rev-1",
          blockIndex: 0,
          charStart: 0,
          charEnd: 999,
        },
        buildEvidence,
      ),
    ).toThrow("The evidence range is outside the selected block.");
    expect(() =>
      linkMockCharacterProfileEvidence(
        project,
        {
          profileId: profile.id,
          documentId: "doc-1",
          revisionId: "rev-1",
          blockIndex: 0,
          charStart: 0,
          charEnd: 0,
        },
        buildEvidence,
      ),
    ).toThrow("The evidence range is empty.");

    expect(
      unlinkMockCharacterProfileEvidence(project, profile.id, evidenceId, buildEvidence).evidence,
    ).toHaveLength(0);
    expect(
      unlinkMockCharacterStateEvidence(project, state.id, stateEvidenceId, buildEvidence).evidence,
    ).toHaveLength(0);
    expect(() =>
      unlinkMockCharacterProfileEvidence(project, profile.id, evidenceId, buildEvidence),
    ).toThrow("That evidence is not linked to this character profile.");
    expect(() =>
      unlinkMockCharacterStateEvidence(project, state.id, stateEvidenceId, buildEvidence),
    ).toThrow("That evidence is not linked to this character state.");
  });
});
