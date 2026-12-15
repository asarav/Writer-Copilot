import { beforeEach, describe, expect, it } from "vitest";
import type {
  CanonReviewItemList,
  CanonReviewSummary,
  DocumentSummary,
  EntitySummary,
  MeaningRecord,
  NarrativeEvent,
  SaveMeaningRecordInput,
} from "@writer-copilot/contracts";
import { mockInvoke } from "@/lib/mock/mock-backend";

beforeEach(async () => {
  localStorage.clear();
  await mockInvoke("open_project", {
    path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
  });
});

describe("canon review mock parity", () => {
  it("aggregates review, stale evidence, knowledge conflicts, and open continuity read-only", async () => {
    const structure = (await mockInvoke("get_narrative_structure")) as { defaultFrameId: string };
    const events = (await mockInvoke("list_events")) as NarrativeEvent[];
    const event = events.find((entry) => !entry.archivedAt)!;
    const workspace = (await mockInvoke("get_workspace")) as { documents: DocumentSummary[] };
    const document = workspace.documents[0]!;
    const revisions = (await mockInvoke("list_revisions", {
      documentId: document.id,
    })) as Array<{ id: string }>;

    const makeMeaning = async (title: string) =>
      (await mockInvoke("save_meaning_record", {
        input: {
          meaningRecordId: null,
          kind: "theme",
          title,
          statement: "Return changes what home means.",
          labels: [],
          frameId: structure.defaultFrameId,
          timelineId: null,
          validFrom: null,
          validTo: null,
          certainty: "certain",
          targets: [],
        } satisfies SaveMeaningRecordInput,
      })) as MeaningRecord;
    const unreviewed = await makeMeaning("Unreviewed return theme");
    const deferred = await makeMeaning("Deferred exile theme");
    await mockInvoke("review_meaning_record", {
      input: { meaningRecordId: deferred.id, status: "deferred", note: null },
    });
    await mockInvoke("link_meaning_record_evidence", {
      input: {
        meaningRecordId: unreviewed.id,
        documentId: document.id,
        revisionId: revisions[0]!.id,
        blockIndex: 0,
        charStart: null,
        charEnd: null,
      },
    });
    await mockInvoke("commit_revision", {
      input: {
        documentId: document.id,
        contentJson: JSON.stringify({
          type: "doc",
          content: [{ type: "paragraph", content: [{ type: "text", text: "Text changed." }] }],
        }),
        baseRevisionId: revisions[0]!.id,
        reason: "manual",
      },
    });

    const character = (await mockInvoke("create_entity", {
      input: { name: "Mara", kind: "character", description: null },
    })) as EntitySummary;
    for (const [stance, accuracy] of [
      ["knows", "accurate"],
      ["misunderstands", "inaccurate"],
    ] as const) {
      await mockInvoke("save_character_knowledge", {
        input: {
          knowledgeId: null,
          entityId: character.id,
          claim: "Boat sank",
          stance,
          accuracy,
          frameId: structure.defaultFrameId,
          timelineId: null,
          eventId: null,
          timeLabel: null,
          validFrom: null,
          validTo: null,
        },
      });
    }

    const location = (await mockInvoke("create_entity", {
      input: { name: "Canon Harbour", kind: "location", description: null },
    })) as EntitySummary;
    for (const value of ["open", "closed"]) {
      const fact = (await mockInvoke("create_fact", {
        input: {
          subjectEntityId: location.id,
          predicate: "status",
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
      await mockInvoke("review_fact", {
        input: { factId: fact.id, status: "confirmed", note: null },
      });
    }
    await mockInvoke("scan_continuity");

    const before = JSON.stringify(await mockInvoke("list_meaning_records"));
    const summary = (await mockInvoke("get_canon_review_summary")) as CanonReviewSummary;
    expect(summary.categories).toHaveLength(12);
    expect(summary.counts.unreviewed).toBeGreaterThanOrEqual(1);
    expect(summary.counts.deferred).toBeGreaterThanOrEqual(1);
    expect(summary.counts.staleEvidence).toBeGreaterThanOrEqual(1);
    expect(summary.counts.knowledgeConflict).toBeGreaterThanOrEqual(1);
    expect(summary.counts.openContinuity).toBeGreaterThanOrEqual(1);
    const meaningCounts = summary.categories.find((entry) => entry.category === "meaning_records");
    expect(meaningCounts?.counts.unreviewed).toBeGreaterThanOrEqual(1);

    const all = (await mockInvoke("list_canon_review_items", {
      input: {},
    })) as CanonReviewItemList;
    expect(all.items.some((item) => item.issue === "open_continuity")).toBe(true);
    expect(all.items.some((item) => item.issue === "knowledge_conflict")).toBe(true);
    expect(all.items.some((item) => item.issue === "deferred")).toBe(true);
    expect(
      all.items.some((item) => item.recordId === unreviewed.id && item.issue === "stale_evidence"),
    ).toBe(true);
    expect(
      all.items.find((item) => item.recordId === unreviewed.id && item.issue === "stale_evidence")
        ?.sources[0]?.stale,
    ).toBe(true);

    const page = (await mockInvoke("list_canon_review_items", {
      input: { limit: 1, offset: 1 },
    })) as CanonReviewItemList;
    expect(page.items).toHaveLength(1);
    expect(page.limit).toBe(1);
    expect(page.offset).toBe(1);
    expect(page.hasMore).toBe(true);

    const filtered = (await mockInvoke("list_canon_review_items", {
      input: { filter: "open_continuity" },
    })) as CanonReviewItemList;
    expect(filtered.items.length).toBeGreaterThan(0);
    expect(filtered.items.every((item) => item.issue === "open_continuity")).toBe(true);
    expect(filtered.items.every((item) => item.category === "continuity")).toBe(true);

    expect(JSON.stringify(await mockInvoke("list_meaning_records"))).toBe(before);
    expect(event.id).toBeTruthy();
  });
});
