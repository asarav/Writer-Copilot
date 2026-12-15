import { describe, expect, it } from "vitest";
import type { SearchGroup, SearchResultItem } from "@writer-copilot/contracts";
import {
  buildSearchInput,
  defaultSearchState,
  hasSearchOptions,
  highlightSegments,
  resetSearchOptions,
  resultAriaLabel,
  revisionLabel,
  scalarLength,
  scalarToUtf16,
  toggleLinkedRecord,
} from "@/features/workspace/search-model";

describe("search model", () => {
  it("builds request inputs and resets options without dropping the query", () => {
    const state = {
      ...defaultSearchState(),
      query: "  harbour  ",
      phrase: true,
      wholeWord: true,
      caseSensitive: true,
      revisionScope: "all" as const,
      linkedTo: ["scene" as const, "fact" as const],
      bookId: "book-1",
      documentId: "doc-1",
    };
    expect(hasSearchOptions(defaultSearchState())).toBe(false);
    expect(hasSearchOptions(state)).toBe(true);
    expect(buildSearchInput(state)).toEqual({
      query: "harbour",
      bookId: "book-1",
      documentId: "doc-1",
      limit: 50,
      caseSensitive: true,
      wholeWord: true,
      phrase: true,
      revisionScope: "all",
      linkedTo: ["scene", "fact"],
    });
    expect(buildSearchInput(state, "tide").query).toBe("tide");
    const reset = resetSearchOptions(state);
    expect(reset).toMatchObject({
      query: "  harbour  ",
      phrase: false,
      wholeWord: false,
      caseSensitive: false,
      revisionScope: "current",
      linkedTo: [],
      bookId: null,
      documentId: null,
    });
    expect(toggleLinkedRecord(["scene"], "fact")).toEqual(["scene", "fact"]);
    expect(toggleLinkedRecord(["scene", "fact"], "scene")).toEqual(["fact"]);
  });

  it("converts scalar offsets to UTF-16 offsets", () => {
    const text = "a😀bé";
    expect(scalarLength(text)).toBe(4);
    expect(scalarToUtf16(text, 0)).toBe(0);
    expect(scalarToUtf16(text, 1)).toBe(1);
    expect(scalarToUtf16(text, 2)).toBe(3);
    expect(scalarToUtf16(text, 4)).toBe(5);
    expect(scalarToUtf16(text, 99)).toBe(5);
    expect(scalarToUtf16(text, -3)).toBe(0);
  });

  it("splits highlighted text on scalar ranges and merges overlaps", () => {
    const text = "a😀bcdef";
    const segments = highlightSegments(text, [
      { start: 3, end: 5 },
      { start: 2, end: 4 },
      { start: 1, end: 3 },
      { start: 6, end: 6 },
      { start: 99, end: 120 },
    ]);
    expect(segments).toEqual([
      { text: "a", highlighted: false },
      { text: "😀bcd", highlighted: true },
      { text: "ef", highlighted: false },
    ]);
    expect(segments.map((segment) => segment.text).join("")).toBe(text);
    expect(highlightSegments("", [{ start: 0, end: 1 }])).toEqual([]);
    expect(highlightSegments("abc", [])).toEqual([{ text: "abc", highlighted: false }]);
    expect(highlightSegments("abc", [{ start: -4, end: 2 }])).toEqual([
      { text: "ab", highlighted: true },
      { text: "c", highlighted: false },
    ]);
  });

  it("formats revision labels and accessible result labels", () => {
    expect(
      revisionLabel({
        isCurrentRevision: true,
        revisionNumber: 2,
        currentRevisionNumber: 2,
      }),
    ).toBe("Current · revision 2");
    expect(
      revisionLabel({
        isCurrentRevision: false,
        revisionNumber: 1,
        currentRevisionNumber: 3,
      }),
    ).toBe("Earlier · revision 1 (current is revision 3)");
    expect(
      revisionLabel({
        isCurrentRevision: false,
        revisionNumber: 1,
        currentRevisionNumber: null,
      }),
    ).toBe("Earlier · revision 1");

    const group: SearchGroup = {
      documentId: "doc-1",
      documentTitle: "Salt Road",
      bookId: "book-1",
      bookTitle: "Book One",
      documentPosition: 0,
      revisionId: "rev-1",
      revisionNumber: 2,
      isCurrentRevision: false,
      currentRevisionNumber: 3,
      items: [],
    };
    const item = {
      kind: "manuscript",
      id: "item-1",
      recordLabel: null,
      blockIndex: 4,
      blockId: "block-4",
      charStart: 0,
      charEnd: 6,
      surface: "harbour",
      excerpt: "The harbour",
      excerptStart: 0,
      highlights: [{ start: 4, end: 11 }],
      truncatedBefore: false,
      truncatedAfter: false,
      linkedRecords: [],
    } satisfies SearchResultItem;
    expect(resultAriaLabel(group, item)).toBe("Open Salt Road, revision 2, block 5: harbour");
    expect(
      resultAriaLabel(
        { ...group, isCurrentRevision: true, revisionNumber: 3, currentRevisionNumber: 3 },
        { ...item, blockIndex: null, surface: "" },
      ),
    ).toBe("Open Salt Road, source");
  });
});
