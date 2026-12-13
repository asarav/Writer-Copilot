import { describe, expect, it } from "vitest";
import {
  EMPTY_DOCUMENT_JSON,
  countWordsInDocument,
  diffParagraphs,
  nodeText,
  parseEditorDocument,
  textBlocks,
} from "@/lib/editor-content";

const document = {
  type: "doc" as const,
  content: [
    {
      type: "paragraph",
      content: [{ type: "text", text: "The tide went out at dawn." }],
    },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Mara found" },
        { type: "text", text: "the boat." },
      ],
    },
    { type: "horizontalRule" },
  ],
};

describe("parseEditorDocument", () => {
  it("parses a ProseMirror document", () => {
    expect(parseEditorDocument(JSON.stringify(document)).content).toHaveLength(3);
  });

  it("falls back to an empty document for malformed input", () => {
    expect(parseEditorDocument("not json")).toEqual(JSON.parse(EMPTY_DOCUMENT_JSON));
    expect(parseEditorDocument('{"type":"paragraph"}')).toEqual(JSON.parse(EMPTY_DOCUMENT_JSON));
  });
});

describe("nodeText", () => {
  it("joins nested text and hard breaks", () => {
    expect(nodeText(document.content[1])).toBe("Mara foundthe boat.");
    expect(nodeText({ type: "hardBreak" })).toBe("\n");
  });
});

describe("countWordsInDocument", () => {
  it("counts words across text nodes", () => {
    expect(countWordsInDocument(document)).toBe(10);
  });

  it("ignores empty or whitespace-only text", () => {
    expect(
      countWordsInDocument({
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: "   " }] }],
      }),
    ).toBe(0);
  });
});

describe("textBlocks", () => {
  it("returns non-empty paragraph blocks and scene breaks", () => {
    expect(textBlocks(document)).toEqual([
      { id: "block-0", type: "paragraph", text: "The tide went out at dawn." },
      { id: "block-1", type: "paragraph", text: "Mara foundthe boat." },
      { id: "block-2", type: "horizontalRule", text: "" },
    ]);
  });
});

describe("diffParagraphs", () => {
  it("reports unchanged, added, and removed paragraphs", () => {
    const diff = diffParagraphs(["one", "two", "three"], ["one", "three", "four"]);
    expect(diff.added).toBe(1);
    expect(diff.removed).toBe(1);
    expect(diff.unchanged).toBe(2);
    expect(diff.lines.map((line) => line.kind)).toEqual(["same", "removed", "same", "added"]);
    expect(diff.truncated).toBe(false);
  });

  it("handles empty sides", () => {
    expect(diffParagraphs([], ["first"]).lines).toEqual([{ kind: "added", text: "first" }]);
    expect(diffParagraphs(["first"], []).lines).toEqual([{ kind: "removed", text: "first" }]);
  });

  it("truncates very large comparisons", () => {
    const many = Array.from({ length: 1600 }, (_, index) => `paragraph ${index}`);
    const diff = diffParagraphs(many, many);
    expect(diff.truncated).toBe(true);
    expect(diff.lines).toHaveLength(800);
  });
});
