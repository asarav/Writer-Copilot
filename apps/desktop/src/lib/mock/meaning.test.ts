import { beforeEach, describe, expect, it } from "vitest";
import type {
  DocumentSummary,
  MeaningRecord,
  NarrativeEvent,
  Scene,
  SaveMeaningRecordInput,
} from "@writer-copilot/contracts";
import { mockInvoke } from "@/lib/mock/mock-backend";

async function context() {
  const structure = (await mockInvoke("get_narrative_structure")) as { defaultFrameId: string };
  const events = (await mockInvoke("list_events")) as NarrativeEvent[];
  const scenes = (await mockInvoke("list_scenes", { documentId: null })) as Scene[];
  const workspace = (await mockInvoke("get_workspace")) as { documents: DocumentSummary[] };
  return {
    frameId: structure.defaultFrameId,
    event: events.find((entry) => !entry.archivedAt)!,
    scene: scenes.find((entry) => !entry.archivedAt)!,
    document: workspace.documents[0]!,
  };
}

function input(
  frameId: string,
  targets: SaveMeaningRecordInput["targets"],
  overrides: Partial<SaveMeaningRecordInput> = {},
): SaveMeaningRecordInput {
  return {
    meaningRecordId: null,
    kind: "theme",
    title: "Homecoming",
    statement: "Return changes what home means.",
    labels: ["identity", "exile"],
    frameId,
    timelineId: null,
    validFrom: "2024-01-01",
    validTo: null,
    certainty: "likely",
    targets,
    ...overrides,
  };
}

beforeEach(async () => {
  localStorage.clear();
  await mockInvoke("open_project", {
    path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
  });
});

describe("meaning mock parity", () => {
  it("validates targets/labels/context, replaces targets, resets review, and locks archive/supersede", async () => {
    const ctx = await context();
    const targets = [
      { kind: "event", id: ctx.event.id },
      { kind: "document", id: ctx.document.id },
      { kind: "scene", id: ctx.scene.id },
    ] as SaveMeaningRecordInput["targets"];
    for (const invalid of [
      input(ctx.frameId, targets, { title: " " }),
      input(ctx.frameId, targets, { labels: ["Same", "same"] }),
      input(ctx.frameId, targets, { frameId: "missing" }),
      input(ctx.frameId, [{ kind: "document", id: "missing" }]),
      input(ctx.frameId, [
        { kind: "event", id: ctx.event.id },
        { kind: "event", id: ctx.event.id },
      ]),
    ]) {
      await expect(mockInvoke("save_meaning_record", { input: invalid })).rejects.toThrow();
    }
    const created = (await mockInvoke("save_meaning_record", {
      input: input(ctx.frameId, targets),
    })) as MeaningRecord;
    expect(created.reviewStatus).toBe("unreviewed");
    expect(created.labels).toEqual(["identity", "exile"]);
    expect(created.targets).toHaveLength(3);
    expect(created.targets.some((target) => target.kind === "scene")).toBe(true);

    const reviewed = (await mockInvoke("review_meaning_record", {
      input: { meaningRecordId: created.id, status: "confirmed", note: "Checked" },
    })) as MeaningRecord;
    expect(reviewed.reviewStatus).toBe("confirmed");
    const edited = (await mockInvoke("save_meaning_record", {
      input: {
        ...input(ctx.frameId, [{ kind: "event", id: ctx.event.id }]),
        meaningRecordId: created.id,
        title: "Homecoming revised",
      },
    })) as MeaningRecord;
    expect(edited.reviewStatus).toBe("unreviewed");
    expect(edited.targets).toHaveLength(1);
    expect(edited.title).toBe("Homecoming revised");

    const workspace = (await mockInvoke("get_workspace")) as {
      documents: Array<{ id: string }>;
    };
    const revisions = (await mockInvoke("list_revisions", {
      documentId: workspace.documents[0]!.id,
    })) as Array<{ id: string }>;
    const link = {
      meaningRecordId: created.id,
      documentId: workspace.documents[0]!.id,
      revisionId: revisions[0]!.id,
      blockIndex: 0,
      charStart: null,
      charEnd: null,
    };
    const linked = (await mockInvoke("link_meaning_record_evidence", {
      input: link,
    })) as MeaningRecord;
    expect(linked.evidence).toHaveLength(1);
    await expect(mockInvoke("link_meaning_record_evidence", { input: link })).rejects.toThrow(
      "already attached",
    );
    const unlinked = (await mockInvoke("unlink_meaning_record_evidence", {
      meaningRecordId: created.id,
      evidenceId: linked.evidence[0]!.id,
    })) as MeaningRecord;
    expect(unlinked.evidence).toHaveLength(0);

    const second = (await mockInvoke("save_meaning_record", {
      input: input(ctx.frameId, [], {
        title: "Exile motif",
        kind: "motif",
        validFrom: "2024-03-01",
      }),
    })) as MeaningRecord;
    const listed = (await mockInvoke("list_meaning_records")) as MeaningRecord[];
    const ids = listed.map((entry) => entry.id);
    expect(ids.indexOf(created.id)).toBeLessThan(ids.indexOf(second.id));

    await mockInvoke("review_meaning_record", {
      input: { meaningRecordId: second.id, status: "superseded", note: null },
    });
    await expect(
      mockInvoke("save_meaning_record", {
        input: {
          ...input(ctx.frameId, []),
          meaningRecordId: second.id,
        },
      }),
    ).rejects.toThrow("superseded meaning record");

    await mockInvoke("archive_meaning_record", { meaningRecordId: created.id });
    const afterArchive = (await mockInvoke("list_meaning_records")) as MeaningRecord[];
    expect(afterArchive.some((entry) => entry.id === created.id)).toBe(false);
    await expect(
      mockInvoke("archive_meaning_record", { meaningRecordId: created.id }),
    ).rejects.toThrow("already archived");
    await expect(
      mockInvoke("review_meaning_record", {
        input: { meaningRecordId: created.id, status: "confirmed", note: null },
      }),
    ).rejects.toThrow("archived meaning record");
  });
});
