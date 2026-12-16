import { describe, expect, it } from "vitest";
import type { EditorialBrief } from "@writer-copilot/contracts";
import {
  canonIssueDetail,
  editorialBriefActions,
} from "@/features/workspace/editorial-brief-model";

function brief(overrides: Partial<EditorialBrief> = {}): EditorialBrief {
  return {
    chapterCount: 0,
    totalWordCount: 0,
    totalReadingMinutes: 0,
    totalSceneCount: 0,
    totalEventCount: 0,
    openSignalCount: 0,
    openReviewCount: 0,
    openContinuityCount: 0,
    unreviewedCanonCount: 0,
    deferredCanonCount: 0,
    staleEvidenceCount: 0,
    knowledgeConflictCount: 0,
    emptyChapterCount: 0,
    unscenedChapterCount: 0,
    chapters: [],
    ...overrides,
  };
}

describe("editorial brief actions", () => {
  it("returns no next steps when nothing is open", () => {
    expect(editorialBriefActions(brief())).toEqual([]);
  });

  it("composes review, signal, continuity, and canon actions from counts", () => {
    const actions = editorialBriefActions(
      brief({
        openReviewCount: 2,
        openSignalCount: 3,
        openContinuityCount: 1,
        unreviewedCanonCount: 4,
        deferredCanonCount: 1,
        staleEvidenceCount: 2,
        knowledgeConflictCount: 1,
      }),
    );
    expect(actions.map((action) => action.id)).toEqual([
      "review-queue",
      "editorial-signals",
      "continuity",
      "canon",
    ]);
    expect(actions[0]).toMatchObject({
      detail: "2 derived items need a decision.",
      target: { kind: "review", section: "queue" },
    });
    expect(actions[1]).toMatchObject({
      detail: "3 open signals on current revisions.",
      target: { kind: "review", section: "signals" },
    });
    expect(actions[2]).toMatchObject({
      detail: "1 open finding to confirm or dismiss.",
      target: { kind: "continuity" },
    });
    expect(actions[3]!.detail).toBe(
      "4 unreviewed records · 1 deferred record · 2 stale evidence links · 1 knowledge conflict",
    );
    expect(actions[3]!.target).toEqual({ kind: "review", section: "canon" });
  });

  it("uses singular wording for one open item", () => {
    const data = brief({ openReviewCount: 1, openSignalCount: 1 });
    const actions = editorialBriefActions(data);
    expect(actions[0]!.detail).toBe("1 derived item needs a decision.");
    expect(actions[1]!.detail).toBe("1 open signal on current revisions.");
    expect(canonIssueDetail(brief({ unreviewedCanonCount: 1 }))).toBe("1 unreviewed record");
  });
});
