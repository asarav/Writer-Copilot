import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { afterEach, describe, expect, it } from "vitest";
import { findTextMatches, sortMatchesDescending } from "@/lib/find-replace";

let editor: Editor | null = null;

function makeEditor(content: string): Editor {
  editor = new Editor({
    extensions: [StarterKit],
    content,
  });
  return editor;
}

afterEach(() => {
  editor?.destroy();
  editor = null;
});

describe("find and replace", () => {
  it("finds each literal occurrence with exact positions", () => {
    const instance = makeEditor("<p>The tide went out at dawn. The tide returned at dusk.</p>");
    const matches = findTextMatches(instance.state.doc, "tide");
    expect(matches).toHaveLength(2);
    const text = instance.state.doc.textBetween(matches[0]!.from, matches[0]!.to);
    expect(text).toBe("tide");
    expect(instance.state.doc.textBetween(matches[1]!.from, matches[1]!.to)).toBe("tide");
  });

  it("honours case sensitivity", () => {
    const instance = makeEditor("<p>The Tide and the tide.</p>");
    expect(findTextMatches(instance.state.doc, "tide")).toHaveLength(2);
    expect(findTextMatches(instance.state.doc, "tide", true)).toHaveLength(1);
  });

  it("finds text across paragraphs and converts back to front", () => {
    const instance = makeEditor("<p>Harbour lights.</p><p>Another harbour.</p>");
    const matches = findTextMatches(instance.state.doc, "harbour");
    expect(matches).toHaveLength(2);
    const ranges = sortMatchesDescending(matches);
    expect(ranges[0]!.from).toBeGreaterThan(ranges[1]!.from);
  });

  it("returns no matches for an empty query", () => {
    const instance = makeEditor("<p>Words.</p>");
    expect(findTextMatches(instance.state.doc, "")).toEqual([]);
  });
});
