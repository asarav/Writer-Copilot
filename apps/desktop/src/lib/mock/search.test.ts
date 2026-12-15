import { describe, expect, it } from "vitest";
import type { SearchInput } from "@writer-copilot/contracts";
import { rebuildMockSearchIndex, searchMockProject, type SearchProject } from "@/lib/mock/search";

function doc(paragraphs: string[]): string {
  return JSON.stringify({
    type: "doc",
    content: paragraphs.map((text) => ({
      type: "paragraph",
      content: text ? [{ type: "text", text }] : [],
    })),
  });
}

function input(query: string, overrides: Partial<SearchInput> = {}): SearchInput {
  return {
    query,
    bookId: null,
    documentId: null,
    limit: null,
    caseSensitive: false,
    wholeWord: false,
    phrase: false,
    revisionScope: "current",
    linkedTo: [],
    ...overrides,
  };
}

function project(): SearchProject {
  return {
    books: [
      { id: "book-1", title: "Book One", position: 0 },
      { id: "book-2", title: "Book Two", position: 1 },
    ],
    documents: [
      { id: "doc-1", bookId: "book-1", title: "Salt Road", position: 0 },
      { id: "doc-2", bookId: "book-1", title: "Small Lies", position: 1 },
      { id: "doc-3", bookId: "book-2", title: "Second Book", position: 0 },
    ],
    revisions: {
      "doc-1": [
        { id: "rev-1-2", revisionNumber: 2 },
        { id: "rev-1-1", revisionNumber: 1 },
      ],
      "doc-2": [{ id: "rev-2-1", revisionNumber: 1 }],
      "doc-3": [{ id: "rev-3-1", revisionNumber: 1 }],
    },
    revisionContent: {
      "rev-1-2": doc(["The inlet changed beside the harbour."]),
      "rev-1-1": doc([
        "The Harbour was wider at dawn.",
        "The harbour bell rang.",
        "The harbourside café.",
      ]),
      "rev-2-1": doc(["A second harbour waited across the bay."]),
      "rev-3-1": doc(["A second book harbour."]),
    },
    mentions: [
      { documentId: "doc-1", revisionId: "rev-1-1", blockIndex: 0, status: "candidate" },
      { documentId: "doc-1", revisionId: "rev-1-1", blockIndex: 1, status: "rejected" },
      { documentId: "doc-1", revisionId: "rev-1-2", blockIndex: 0, status: "confirmed" },
    ],
    scenes: [
      {
        documentId: "doc-1",
        revisionId: "rev-1-1",
        startBlock: 0,
        endBlock: 1,
        archivedAt: null,
      },
      {
        documentId: "doc-1",
        revisionId: "rev-1-2",
        startBlock: 0,
        endBlock: 0,
        archivedAt: null,
      },
    ],
    events: [
      {
        archivedAt: null,
        evidence: [{ documentId: "doc-1", revisionId: "rev-1-1", blockIndex: 1 }],
      },
      {
        archivedAt: "2026-01-01T00:00:00.000Z",
        evidence: [{ documentId: "doc-1", revisionId: "rev-1-1", blockIndex: 0 }],
      },
    ],
    entities: [
      {
        facts: [
          {
            evidence: [{ documentId: "doc-1", revisionId: "rev-1-1", blockIndex: 0 }],
          },
        ],
      },
    ],
  };
}

describe("mock source-grounded search", () => {
  it("matches literally with offsets, excerpts, and highlights", () => {
    const data = project();
    const response = searchMockProject(data, input("harbour"));
    expect(response.query).toBe("harbour");
    expect(response.revisionScope).toBe("current");
    expect(response.total).toBe(3);
    expect(response.groups.map((group) => group.documentId)).toEqual(["doc-1", "doc-2", "doc-3"]);
    const item = response.groups[0]?.items[0];
    expect(item).toMatchObject({
      kind: "manuscript",
      id: "manuscript:rev-1-2:0:29:36",
      blockIndex: 0,
      blockId: "block-0",
      charStart: 29,
      charEnd: 36,
      surface: "harbour",
      excerpt: "The inlet changed beside the harbour.",
      excerptStart: 0,
      truncatedBefore: false,
      truncatedAfter: false,
    });
    expect(item?.highlights).toEqual([{ start: 29, end: 36 }]);
    expect(item?.linkedRecords).toEqual(["mention", "scene"]);
    expect(response.groups[0]).toMatchObject({
      documentTitle: "Salt Road",
      bookTitle: "Book One",
      revisionNumber: 2,
      isCurrentRevision: true,
      currentRevisionNumber: 2,
    });
  });

  it("handles scalar offsets, mid-word matches, whole words, phrases, and case", () => {
    const data = project();
    data.revisionContent["rev-2-1"] = doc(["Élan: harbour harbour-side harbourside café."]);
    const literal = searchMockProject(data, input("arb", { documentId: "doc-2" }));
    expect(literal.total).toBe(1);
    const mid = literal.groups[0]?.items[0];
    expect(mid?.charStart).toBe(7);
    expect(mid?.charEnd).toBe(10);
    expect(mid?.highlights).toEqual([
      { start: 7, end: 10 },
      { start: 15, end: 18 },
      { start: 28, end: 31 },
    ]);

    expect(searchMockProject(data, input("harb", { wholeWord: true })).total).toBe(0);
    expect(searchMockProject(data, input("arb", { wholeWord: true })).total).toBe(0);
    expect(
      searchMockProject(data, input("harbour", { documentId: "doc-2", wholeWord: true })).total,
    ).toBe(1);
    expect(
      searchMockProject(data, input("harbour harbour-side", { phrase: true, documentId: "doc-2" }))
        .total,
    ).toBe(1);
    expect(searchMockProject(data, input("harbour-side", { documentId: "doc-2" })).total).toBe(1);
    const caseSensitive = searchMockProject(
      data,
      input("Harbour was wider", { revisionScope: "all", caseSensitive: true }),
    );
    expect(caseSensitive.total).toBe(1);
    expect(caseSensitive.groups[0]?.documentId).toBe("doc-1");
    expect(caseSensitive.groups[0]?.revisionId).toBe("rev-1-1");
    expect(
      searchMockProject(data, input("Harbour was wider", { revisionScope: "all" })).total,
    ).toBe(1);
  });

  it("aligns long prose excerpts to word boundaries", () => {
    const data = project();
    const longText = `${"alpha bravo charlie delta echo foxtrot golf hotel india juliet kilo lima mike ".repeat(2)}needle${" november oscar papa quebec romeo sierra tango uniform victor whiskey ".repeat(2)}`;
    data.revisionContent["rev-2-1"] = doc([longText]);
    const response = searchMockProject(data, input("needle", { documentId: "doc-2" }));
    const item = response.groups[0]?.items[0];
    expect(item).toBeDefined();
    const characters = [...longText];
    const start = item!.excerptStart ?? 0;
    const end = start + [...item!.excerpt].length;
    expect(item!.truncatedBefore).toBe(true);
    expect(item!.truncatedAfter).toBe(true);
    expect(characters[start - 1]).toMatch(/\s/u);
    expect(characters[start]).not.toMatch(/\s/u);
    expect(characters[end]).toMatch(/\s/u);
    expect(characters[end - 1]).toMatch(/[\p{L}\p{N}]/u);
    expect(item!.excerpt).toContain("needle");
  });

  it("splits current, historical, and all revision scopes", () => {
    const data = project();
    const current = searchMockProject(data, input("harbour"));
    expect(current.groups.every((group) => group.isCurrentRevision)).toBe(true);

    const historical = searchMockProject(data, input("harbour", { revisionScope: "historical" }));
    expect(historical.total).toBe(3);
    expect(historical.groups).toHaveLength(1);
    expect(historical.groups[0]).toMatchObject({
      documentId: "doc-1",
      revisionId: "rev-1-1",
      revisionNumber: 1,
      isCurrentRevision: false,
      currentRevisionNumber: 2,
    });

    const all = searchMockProject(data, input("harbour", { revisionScope: "all" }));
    expect(all.total).toBe(6);
    expect(all.groups.map((group) => `${group.documentId}:${group.revisionId}`)).toEqual([
      "doc-1:rev-1-2",
      "doc-1:rev-1-1",
      "doc-2:rev-2-1",
      "doc-3:rev-3-1",
    ]);
  });

  it("filters linked records with AND semantics and ignores rejected or archived records", () => {
    const data = project();
    const historical = { revisionScope: "all" as const };
    const bell = searchMockProject(data, input("bell", historical));
    expect(bell.groups[0]?.items[0]?.linkedRecords).toEqual(["scene", "event"]);
    expect(
      searchMockProject(data, input("bell", { ...historical, linkedTo: ["mention"] })).total,
    ).toBe(0);
    expect(
      searchMockProject(data, input("bell", { ...historical, linkedTo: ["event", "scene"] })).total,
    ).toBe(1);
    expect(
      searchMockProject(data, input("bell", { ...historical, linkedTo: ["event", "fact"] })).total,
    ).toBe(0);

    const dawn = searchMockProject(data, input("dawn", historical));
    expect(dawn.groups[0]?.items[0]?.linkedRecords).toEqual(["mention", "scene", "fact"]);
    expect(
      searchMockProject(
        data,
        input("dawn", { ...historical, linkedTo: ["mention", "fact", "scene", "scene"] }),
      ).total,
    ).toBe(1);

    data.events[0]!.archivedAt = "2026-01-02T00:00:00.000Z";
    data.scenes[0]!.archivedAt = "2026-01-02T00:00:00.000Z";
    data.mentions[0]!.status = "rejected";
    expect(
      searchMockProject(data, input("bell", { ...historical, linkedTo: ["event"] })).total,
    ).toBe(0);
    expect(
      searchMockProject(data, input("bell", { ...historical, linkedTo: ["scene"] })).total,
    ).toBe(0);
    expect(
      searchMockProject(data, input("dawn", { ...historical, linkedTo: ["mention"] })).total,
    ).toBe(0);
    expect(
      searchMockProject(data, input("dawn", { ...historical, linkedTo: ["fact"] })).total,
    ).toBe(1);
  });

  it("respects book and document filters, limits, exact totals, and empty revisions", () => {
    const data = project();
    const byBook = searchMockProject(data, input("harbour", { bookId: "book-2" }));
    expect(byBook.total).toBe(1);
    expect(byBook.groups[0]?.documentId).toBe("doc-3");
    const byDocument = searchMockProject(data, input("harbour", { documentId: "doc-2" }));
    expect(byDocument.total).toBe(1);
    expect(byDocument.groups[0]?.documentId).toBe("doc-2");
    expect(searchMockProject(data, input("harbour", { bookId: "missing" })).total).toBe(0);

    const limited = searchMockProject(data, input("harbour", { limit: 2 }));
    expect(limited.total).toBe(3);
    expect(limited.limit).toBe(2);
    expect(limited.groups.flatMap((group) => group.items)).toHaveLength(2);
    expect(searchMockProject(data, input("harbour", { limit: 999 })).limit).toBe(100);
    expect(searchMockProject(data, input("harbour", { limit: 0 })).limit).toBe(1);

    data.revisions["doc-1"]!.unshift({ id: "rev-1-3", revisionNumber: 3 });
    data.revisionContent["rev-1-3"] = doc([""]);
    const current = searchMockProject(data, input("harbour"));
    expect(current.total).toBe(2);
    expect(current.groups.map((group) => group.documentId)).toEqual(["doc-2", "doc-3"]);
    const status = rebuildMockSearchIndex(data);
    expect(status.indexedDocuments).toBe(3);
    expect(status.indexedRevisions).toBe(5);
    expect(status.indexedBlocks).toBe(6);

    delete data.revisions["doc-1"];
    const archived = searchMockProject(data, input("harbour"));
    expect(archived.total).toBe(2);
  });

  it("returns empty results for short or punctuation-only queries and validates limits", () => {
    const data = project();
    const snapshot = JSON.stringify(data);
    expect(searchMockProject(data, input("t")).total).toBe(0);
    expect(searchMockProject(data, input("---")).total).toBe(0);
    expect(() => searchMockProject(data, input("a".repeat(201)))).toThrowError(/200/);
    expect(() =>
      searchMockProject(
        data,
        input("one two three four five six seven eight nine ten eleven twelve thirteen"),
      ),
    ).toThrowError(/12/);
    expect(() => searchMockProject(data, input("tide\u0007"))).toThrowError(/control/);
    expect(JSON.stringify(data)).toBe(snapshot);
  });
});
