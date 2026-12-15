import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ContinuityFindingList,
  ContinuityRule,
  ContinuityStatus,
} from "@writer-copilot/contracts";
import {
  listMockContinuity,
  resolveMockContinuity,
  scanMockContinuity,
  type ContinuityProject,
  type MockContinuityFinding,
} from "@/lib/mock/continuity";

function hashContent(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function document(paragraphs: string[]): string {
  return JSON.stringify({
    type: "doc",
    content: paragraphs.map((text) => ({
      type: "paragraph",
      content: [{ type: "text", text }],
    })),
  });
}

function makeProject(): ContinuityProject {
  return {
    documents: [{ id: "doc-1", title: "One" }],
    archived: [],
    revisions: {
      "doc-1": [{ id: "rev-1", revisionNumber: 1 }],
    },
    revisionContent: {
      "rev-1": document(["Anna enters the hall.", "Rain falls outside.", "The lantern burns low."]),
    },
    entities: [
      {
        id: "entity-mara",
        kind: "character",
        name: "Mara",
        status: "active",
        facts: [],
      },
      {
        id: "entity-hall",
        kind: "location",
        name: "Hall",
        status: "active",
        facts: [],
      },
      {
        id: "entity-stable",
        kind: "location",
        name: "Stable",
        status: "active",
        facts: [],
      },
      {
        id: "entity-other",
        kind: "character",
        name: "Elin",
        status: "active",
        facts: [],
      },
    ],
    narrativeFrames: [{ id: "frame-1", label: "Outer frame", archivedAt: null }],
    narrativeTimelines: [{ id: "timeline-1", label: "Main line", archivedAt: null }],
    scenes: [],
    events: [],
    continuityFindings: [],
  };
}

function addFact(
  project: ContinuityProject,
  id: string,
  overrides: Partial<ContinuityProject["entities"][number]["facts"][number]> = {},
) {
  const subject = project.entities.find((entity) => entity.id === "entity-mara")!;
  subject.facts.push({
    id,
    subjectEntityId: subject.id,
    predicate: "Title",
    objectEntityId: null,
    objectValue: "Queen",
    frame: "objective",
    timeline: "Main line",
    validFrom: "2024-01-01",
    validTo: "2024-06-30",
    reviewStatus: "confirmed",
    evidence: [],
    ...overrides,
  });
}

function addScene(
  project: ContinuityProject,
  id: string,
  overrides: Partial<ContinuityProject["scenes"][number]> = {},
) {
  project.scenes.push({
    id,
    documentId: "doc-1",
    revisionId: "rev-1",
    startBlock: 0,
    endBlock: 1,
    title: "Arrival",
    summary: "Anna returns.",
    frameId: "frame-1",
    timelineId: "timeline-1",
    locationEntityId: "entity-hall",
    reviewStatus: "confirmed",
    archivedAt: null,
    ...overrides,
  });
}

function addEvent(
  project: ContinuityProject,
  id: string,
  overrides: Partial<ContinuityProject["events"][number]> = {},
) {
  project.events.push({
    id,
    title: "Event",
    summary: "An event.",
    frameId: "frame-1",
    timelineId: "timeline-1",
    locationEntityId: "entity-stable",
    timeLabel: "Dusk",
    validFrom: "2024-01-01",
    validTo: "2024-03-31",
    reviewStatus: "confirmed",
    archivedAt: null,
    participantEntityIds: [],
    sceneIds: [],
    evidence: [],
    ...overrides,
  });
}

function scan(project: ContinuityProject) {
  return scanMockContinuity(project);
}

function list(
  project: ContinuityProject,
  input: Partial<Parameters<typeof listMockContinuity>[1]> = {},
): ContinuityFindingList {
  return listMockContinuity(project, {
    rule: null,
    status: null,
    limit: null,
    offset: null,
    ...input,
  });
}

function seedMixed(project: ContinuityProject) {
  addFact(project, "fact-likely-a", {
    objectValue: "Queen",
    validFrom: "2024-01-01",
    validTo: "2024-06-30",
  });
  addFact(project, "fact-likely-b", {
    objectValue: "King",
    validFrom: "2024-06-01",
    validTo: "2024-12-31",
  });
  const subject = project.entities.find((entity) => entity.id === "entity-mara")!;
  subject.facts[0]!.evidence.push({
    id: "evidence-1",
    documentId: "doc-1",
    revisionId: "rev-1",
    blockIndex: 0,
    charStart: null,
    charEnd: null,
    excerpt: "Anna enters the hall.",
    excerptHash: hashContent("Anna enters the hall."),
    createdAt: "2024-01-01T00:00:00.000Z",
  });
  addFact(project, "fact-possible-a", {
    predicate: "Mood",
    objectValue: "Calm",
    validFrom: null,
    validTo: null,
  });
  addFact(project, "fact-possible-b", {
    predicate: "Mood",
    objectValue: "Angry",
    validFrom: "2024-02-01",
    validTo: null,
  });
  addFact(project, "fact-disjoint-a", {
    predicate: "Seat",
    objectValue: "North",
    validFrom: "2024-01-01",
    validTo: "2024-01-31",
  });
  addFact(project, "fact-disjoint-b", {
    predicate: "Seat",
    objectValue: "South",
    validFrom: "2024-03-01",
    validTo: "2024-03-31",
  });
  addScene(project, "scene-1");
  addEvent(project, "event-scene", {
    title: "Arrival event",
    locationEntityId: "entity-stable",
    sceneIds: ["scene-1"],
  });
  addEvent(project, "event-a", {
    title: "Morning ride",
    locationEntityId: "entity-hall",
    validFrom: "2024-04-01",
    validTo: "2024-06-30",
    participantEntityIds: ["entity-mara"],
  });
  addEvent(project, "event-b", {
    title: "Evening dinner",
    locationEntityId: "entity-stable",
    validFrom: "2024-06-01",
    validTo: "2024-08-31",
    participantEntityIds: ["entity-mara"],
  });
}

describe("mock continuity analysis", () => {
  it("scans all deterministic rules, resolves sides, and is idempotent", () => {
    const project = makeProject();
    seedMixed(project);
    const first = scan(project);
    expect(first).toEqual({ created: 4, updated: 0, removed: 0, unchanged: 0, open: 4 });

    const result = list(project, { status: "open" });
    expect(result.total).toBe(4);
    expect(result.counts).toEqual({ open: 4, possible: 1, likely: 3, confirmed: 0, dismissed: 0 });
    expect(result.items.slice(0, 3).every((item) => item.status === "likely")).toBe(true);
    expect(result.items[3]!.status).toBe("possible");

    const fact = result.items.find(
      (item) => item.rule === "factValueConflict" && item.status === "likely",
    )!;
    expect(fact.sideA.kind).toBe("fact");
    expect(fact.sideA.title).toBe("Mara");
    expect(fact.sideA.frameLabel).toBe("Objective");
    expect(fact.sideA.timelineLabel).toBe("Main line");
    expect(fact.sideA.passages[0]).toMatchObject({
      excerpt: "Anna enters the hall.",
      blockIndex: 0,
      isCurrentRevision: true,
      isStale: false,
      staleReason: null,
    });
    expect(fact.isStale).toBe(false);

    const sceneFinding = result.items.find((item) => item.rule === "sceneEventLocation")!;
    expect(sceneFinding.sideA.kind).toBe("scene");
    expect(sceneFinding.sideA.title).toBe("Arrival");
    expect(sceneFinding.sideA.frameLabel).toBe("Outer frame");
    expect(sceneFinding.sideA.passages[0]).toMatchObject({
      blockIndex: 0,
      endBlock: 1,
      excerpt: "Anna enters the hall.\n\nRain falls outside.",
      isStale: false,
    });

    const doubleBooking = result.items.find((item) => item.rule === "participantDoubleBooking")!;
    expect(doubleBooking.title).toBe("Double booking for Mara");
    expect(doubleBooking.sideA.title).toBe("Morning ride");
    expect(doubleBooking.sideB.title).toBe("Evening dinner");

    const second = scan(project);
    expect(second).toEqual({ created: 0, updated: 0, removed: 0, unchanged: 4, open: 4 });
    const after = list(project);
    expect(after.items.map((item) => [item.id, item.createdAt, item.updatedAt])).toEqual(
      result.items.map((item) => [item.id, item.createdAt, item.updatedAt]),
    );
  });

  it("skips non-conflicting facts and events and ignores non-confirmed records", () => {
    const project = makeProject();
    addFact(project, "same-a", { objectValue: "Queen" });
    addFact(project, "same-b", { objectValue: "  queen " });
    addFact(project, "frame-a", { predicate: "Rank", objectValue: "One" });
    addFact(project, "frame-b", { predicate: "Rank", objectValue: "Two", frame: "legend" });
    addFact(project, "timeline-a", { predicate: "Seat", objectValue: "One" });
    addFact(project, "timeline-b", {
      predicate: "Seat",
      objectValue: "Two",
      timeline: "Other line",
    });
    addFact(project, "disjoint-a", { predicate: "Age", objectValue: "20" });
    addFact(project, "disjoint-b", {
      predicate: "Age",
      objectValue: "30",
      validFrom: "2024-07-01",
      validTo: "2024-08-01",
    });
    addFact(project, "unreviewed-a", { predicate: "Eyes", objectValue: "Blue" });
    addFact(project, "unreviewed-b", {
      predicate: "Eyes",
      objectValue: "Green",
      reviewStatus: "unreviewed",
    });
    addEvent(project, "event-1", {
      participantEntityIds: ["entity-mara"],
      locationEntityId: "entity-hall",
    });
    addEvent(project, "event-2", {
      participantEntityIds: ["entity-mara"],
      locationEntityId: "entity-hall",
    });
    addEvent(project, "event-3", {
      participantEntityIds: ["entity-other"],
      locationEntityId: "entity-stable",
    });
    addEvent(project, "event-4", {
      participantEntityIds: ["entity-mara"],
      locationEntityId: "entity-stable",
      validFrom: "2024-05-01",
      validTo: "2024-06-01",
    });
    addEvent(project, "event-missing-window", {
      participantEntityIds: ["entity-mara"],
      locationEntityId: "entity-hall",
      validTo: null,
    });
    const result = scan(project);
    expect(result.open).toBe(0);
    expect(list(project).items).toEqual([]);
  });

  it("updates changed findings, removes vanished open findings, and marks stale sources", () => {
    const project = makeProject();
    addFact(project, "fact-a", { validFrom: "2024-01-01", validTo: "2024-06-30" });
    addFact(project, "fact-b", {
      objectValue: "King",
      validFrom: "2024-06-01",
      validTo: "2024-12-31",
    });
    const subject = project.entities.find((entity) => entity.id === "entity-mara")!;
    subject.facts[0]!.evidence.push({
      id: "evidence-1",
      documentId: "doc-1",
      revisionId: "rev-1",
      blockIndex: 0,
      charStart: null,
      charEnd: null,
      excerpt: "Anna enters the hall.",
      excerptHash: hashContent("Anna enters the hall."),
      createdAt: "2024-01-01T00:00:00.000Z",
    });
    addScene(project, "scene-1");
    addEvent(project, "event-1", { locationEntityId: "entity-stable", sceneIds: ["scene-1"] });
    scan(project);
    const before = list(project);
    const factFinding = before.items.find((item) => item.rule === "factValueConflict")!;

    subject.facts[0]!.objectValue = "Ruler";
    project.scenes[0]!.locationEntityId = "entity-stable";
    const updated = scan(project);
    expect(updated).toMatchObject({ created: 0, updated: 1, removed: 1, unchanged: 0, open: 1 });
    const after = list(project);
    expect(after.total).toBe(1);
    expect(after.items[0]!.id).toBe(factFinding.id);
    expect(after.items[0]!.explanation).toContain("Ruler");
    expect(after.items.every((item) => item.rule !== "sceneEventLocation")).toBe(true);

    // A newer revision makes the evidence passage stale but not the finding.
    project.revisions["doc-1"]!.unshift({ id: "rev-2", revisionNumber: 2 });
    project.revisionContent["rev-2"] = document(["Changed text."]);
    const stalePassage = list(project).items[0]!;
    expect(stalePassage.isStale).toBe(false);
    expect(stalePassage.sideA.passages[0]).toMatchObject({
      isStale: true,
      isCurrentRevision: false,
      staleReason: "The document has a newer revision.",
    });
  });

  it("marks scene ranges stale and sides stale when records disappear or change", () => {
    const project = makeProject();
    addScene(project, "scene-1");
    addEvent(project, "event-1", { locationEntityId: "entity-stable", sceneIds: ["scene-1"] });
    addFact(project, "fact-a", { validFrom: null, validTo: null });
    addFact(project, "fact-b", { objectValue: "King", validFrom: null, validTo: null });
    scan(project);
    project.scenes[0]!.endBlock = 99;
    let sceneFinding = list(project).items.find((item) => item.rule === "sceneEventLocation")!;
    expect(sceneFinding.sideA.passages[0]).toMatchObject({
      isStale: true,
      isCurrentRevision: true,
      staleReason: "The anchored block range no longer exists.",
    });

    project.revisions["doc-1"]!.unshift({ id: "rev-2", revisionNumber: 2 });
    project.revisionContent["rev-2"] = document(["Changed text."]);
    sceneFinding = list(project).items.find((item) => item.rule === "sceneEventLocation")!;
    expect(sceneFinding.sideA.passages[0]).toMatchObject({
      isStale: true,
      isCurrentRevision: false,
      staleReason: "The document has a newer revision.",
    });

    const subject = project.entities.find((entity) => entity.id === "entity-mara")!;
    subject.facts[1]!.reviewStatus = "rejected";
    const factFinding = list(project).items.find((item) => item.rule === "factValueConflict")!;
    expect(factFinding.isStale).toBe(true);
    expect(factFinding.sideB.isStale).toBe(true);

    subject.facts = subject.facts.filter((fact) => fact.id !== "fact-a");
    const missing = list(project).items.find((item) => item.rule === "factValueConflict")!;
    expect(missing.sideA.title).toBe("Missing fact");
    expect(missing.sideA.passages).toEqual([]);
  });

  it("filters with independent counts, stable ordering, and pagination", () => {
    const project = makeProject();
    seedMixed(project);
    scan(project);

    const likely = list(project, { status: "likely" });
    expect(likely.total).toBe(3);
    expect(likely.items.every((item) => item.status === "likely")).toBe(true);
    expect(likely.counts.open).toBe(4);
    expect(likely.counts.possible).toBe(1);

    const factsPossible = list(project, {
      rule: "factValueConflict" as ContinuityRule,
      status: "possible" as ContinuityStatus,
    });
    expect(factsPossible.total).toBe(1);
    expect(factsPossible.items[0]!.status).toBe("possible");
    expect(factsPossible.counts).toEqual({
      open: 2,
      possible: 1,
      likely: 1,
      confirmed: 0,
      dismissed: 0,
    });

    const clampedLow = list(project, { limit: 0 });
    expect(clampedLow.limit).toBe(1);
    expect(clampedLow.items).toHaveLength(1);
    const clampedHigh = list(project, { limit: 500 });
    expect(clampedHigh.limit).toBe(100);

    const pageOne = list(project, { limit: 2, offset: 0 });
    const pageTwo = list(project, { limit: 2, offset: 2 });
    expect(pageOne.items).toHaveLength(2);
    expect(pageTwo.items).toHaveLength(2);
    expect(pageOne.items[0]!.status).toBe("likely");
    const ids = new Set([...pageOne.items, ...pageTwo.items].map((item) => item.id));
    expect(ids.size).toBe(4);

    const ruleOrder = list(project).items.map((item) => item.rule);
    expect(ruleOrder).toEqual([
      "factValueConflict",
      "participantDoubleBooking",
      "sceneEventLocation",
      "factValueConflict",
    ]);
  });

  it("keeps reviewed findings across rescans, rejects terminal changes, and validates notes", () => {
    const project = makeProject();
    seedMixed(project);
    scan(project);
    const open = list(project, { status: "open" }).items;
    const likely = open.find((item) => item.status === "likely")!;
    const possible = open.find((item) => item.status === "possible")!;

    const confirmed = resolveMockContinuity(project, {
      findingId: likely.id,
      action: "confirm",
      note: "  Canon choice  ",
    });
    expect(confirmed.status).toBe("confirmed");
    expect(confirmed.reviewNote).toBe("Canon choice");
    expect(confirmed.reviewedAt).not.toBeNull();

    const dismissed = resolveMockContinuity(project, {
      findingId: possible.id,
      action: "dismiss",
      note: null,
    });
    expect(dismissed.status).toBe("dismissed");
    expect(dismissed.reviewNote).toBe("");

    expect(() =>
      resolveMockContinuity(project, {
        findingId: likely.id,
        action: "dismiss",
        note: null,
      }),
    ).toThrow(/already resolved/);
    expect(() =>
      resolveMockContinuity(project, {
        findingId: "missing",
        action: "confirm",
        note: null,
      }),
    ).toThrow(/no longer exists/);
    expect(() =>
      resolveMockContinuity(project, {
        findingId: open[2]!.id,
        action: "confirm",
        note: "x".repeat(1001),
      }),
    ).toThrow(/1000 characters/);

    const fact = project.entities[0]!.facts[0]!;
    fact.reviewStatus = "rejected";
    const rescanned = scan(project);
    expect(rescanned.updated).toBe(0);
    expect(rescanned.removed).toBe(0);
    expect(rescanned.open).toBe(2);

    const confirmedAfter = list(project, { status: "confirmed" });
    expect(confirmedAfter.total).toBe(1);
    expect(confirmedAfter.items[0]!.id).toBe(confirmed.id);
    expect(confirmedAfter.items[0]!.reviewNote).toBe("Canon choice");
    expect(confirmedAfter.items[0]!.reviewedAt).toBe(confirmed.reviewedAt);
    const dismissedAfter = list(project, { status: "dismissed" });
    expect(dismissedAfter.total).toBe(1);
    expect(dismissedAfter.items[0]!.id).toBe(dismissed.id);
  });
});

describe("mock continuity command routing", () => {
  let invoke: (command: string, args?: unknown) => Promise<unknown>;

  beforeEach(async () => {
    vi.resetModules();
    localStorage.clear();
    const module = await import("@/lib/mock/mock-backend");
    invoke = module.mockInvoke;
  });

  it("routes scan, list, and resolve through the mock backend", async () => {
    await invoke("open_project", {
      path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
    });
    const entity = (await invoke("create_entity", {
      input: { name: "Mara", kind: "character", description: null },
    })) as { id: string };
    const createFact = async (value: string) => {
      const fact = (await invoke("create_fact", {
        input: {
          subjectEntityId: entity.id,
          predicate: "Title",
          objectEntityId: null,
          objectValue: value,
          valueType: "text",
          frame: "objective",
          timeline: null,
          validFrom: null,
          validTo: null,
          temporalNote: null,
          confidence: null,
        },
      })) as { id: string };
      await invoke("review_fact", {
        input: { factId: fact.id, status: "confirmed", note: null },
      });
    };
    await createFact("Queen");
    await createFact("King");
    const scanned = (await invoke("scan_continuity")) as {
      created: number;
      open: number;
    };
    expect(scanned.created).toBe(1);
    expect(scanned.open).toBe(1);
    const listed = (await invoke("list_continuity_findings", {
      input: { rule: null, status: "open", limit: null, offset: null },
    })) as ContinuityFindingList;
    expect(listed.total).toBe(1);
    const finding: MockContinuityFinding = listed.items[0]! as unknown as MockContinuityFinding;
    const resolved = (await invoke("resolve_continuity_finding", {
      input: { findingId: finding.id, action: "confirm", note: "Resolved." },
    })) as { status: string; reviewNote: string };
    expect(resolved.status).toBe("confirmed");
    expect(resolved.reviewNote).toBe("Resolved.");
  });
});
