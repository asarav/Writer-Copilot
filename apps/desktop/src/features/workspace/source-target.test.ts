import { describe, expect, it, vi } from "vitest";
import { findQueryForExcerpt, resolveSourceRevision } from "@/features/workspace/source-target";

describe("resolveSourceRevision", () => {
  it("rejects a source when the revision changes between render and click", async () => {
    const loadDocument = vi.fn(async () => ({ revisionId: "revision-2" }));
    const result = await resolveSourceRevision({ revisionId: "revision-1" }, loadDocument);
    expect(result.stale).toBe(true);
    expect(result.content).toEqual({ revisionId: "revision-2" });
    expect(loadDocument).toHaveBeenCalledTimes(1);
  });

  it("accepts a matching revision and skips the guard for unversioned targets", async () => {
    const matching = await resolveSourceRevision({ revisionId: "revision-1" }, async () => ({
      revisionId: "revision-1",
    }));
    expect(matching).toEqual({ stale: false, content: { revisionId: "revision-1" } });

    const unversioned = vi.fn(async () => ({ revisionId: "revision-2" }));
    const result = await resolveSourceRevision({ revisionId: null }, unversioned);
    expect(result).toEqual({ stale: false, content: null });
    expect(unversioned).not.toHaveBeenCalled();
    expect(findQueryForExcerpt("First line\nSecond line")).toBe("First line");
  });
});
