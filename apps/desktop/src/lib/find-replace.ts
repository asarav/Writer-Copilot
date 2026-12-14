import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

export interface TextMatch {
  from: number;
  to: number;
}

/**
 * Find literal text inside a ProseMirror document. Matches that cross a mark
 * boundary (for example half bold, half plain) are not joined, which keeps
 * replacement positions exact.
 */
export function findTextMatches(
  document: ProseMirrorNode,
  query: string,
  caseSensitive = false,
): TextMatch[] {
  const needle = caseSensitive ? query : query.toLocaleLowerCase();
  if (!needle) return [];

  const matches: TextMatch[] = [];
  document.descendants((node, position) => {
    if (!node.isText) return;
    const text = node.text ?? "";
    const haystack = caseSensitive ? text : text.toLocaleLowerCase();
    let index = 0;
    while (index <= haystack.length - needle.length) {
      const found = haystack.indexOf(needle, index);
      if (found === -1) break;
      matches.push({ from: position + found, to: position + found + needle.length });
      index = found + Math.max(needle.length, 1);
    }
  });
  return matches;
}

export function sortMatchesDescending(matches: TextMatch[]): TextMatch[] {
  return [...matches].sort((left, right) => right.from - left.from);
}
