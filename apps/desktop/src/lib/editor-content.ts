export interface EditorMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface EditorNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: EditorNode[];
  marks?: EditorMark[];
  text?: string;
}

export interface EditorDocument {
  type: "doc";
  content?: EditorNode[];
}

export const EMPTY_DOCUMENT_JSON = JSON.stringify({
  type: "doc",
  content: [{ type: "paragraph" }],
});

export function parseEditorDocument(json: string): EditorDocument {
  try {
    const parsed: unknown = JSON.parse(json);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      (parsed as { type?: unknown }).type === "doc"
    ) {
      return parsed as EditorDocument;
    }
  } catch {
    // Fall through to an empty document. Rust validates content before it is
    // ever persisted, so this only protects against local corruption.
  }
  return JSON.parse(EMPTY_DOCUMENT_JSON) as EditorDocument;
}

export function nodeText(node: EditorNode): string {
  if (node.type === "text") return node.text ?? "";
  if (node.type === "hardBreak") return "\n";
  return (node.content ?? []).map(nodeText).join("");
}

export function countWordsInDocument(document: EditorDocument): number {
  let total = 0;
  const visit = (node: EditorNode) => {
    if (node.type === "text") {
      total += (node.text ?? "").split(/\s+/).filter(Boolean).length;
    }
    for (const child of node.content ?? []) visit(child);
  };
  visit(document as EditorNode);
  return total;
}

export interface TextBlock {
  id: string;
  type: string;
  text: string;
}

export function textBlocks(document: EditorDocument): TextBlock[] {
  return (document.content ?? [])
    .map((node, index) => ({
      id: `block-${index}`,
      type: node.type,
      text: nodeText(node).trim(),
    }))
    .filter((block) => block.text.length > 0 || block.type === "horizontalRule");
}

export type DiffKind = "same" | "added" | "removed";

export interface DiffLine {
  kind: DiffKind;
  text: string;
}

export interface ParagraphDiff {
  lines: DiffLine[];
  added: number;
  removed: number;
  unchanged: number;
  truncated: boolean;
}

const DIFF_LIMIT = 1500;
const RENDER_LIMIT = 800;

/**
 * Paragraph-level LCS diff. Good enough to answer "what changed?" without
 * pulling a text-diff engine into the renderer. Large documents are truncated
 * to keep the comparison bounded.
 */
export function diffParagraphs(base: string[], next: string[]): ParagraphDiff {
  const truncated = base.length > DIFF_LIMIT || next.length > DIFF_LIMIT;
  const a = base.slice(0, DIFF_LIMIT);
  const b = next.slice(0, DIFF_LIMIT);
  const width = b.length + 1;
  const table = new Uint32Array((a.length + 1) * width);

  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      const index = i * width + j;
      table[index] =
        a[i] === b[j]
          ? (table[(i + 1) * width + j + 1] ?? 0) + 1
          : Math.max(table[(i + 1) * width + j] ?? 0, table[i * width + j + 1] ?? 0);
    }
  }

  const lines: DiffLine[] = [];
  let added = 0;
  let removed = 0;
  let unchanged = 0;
  let i = 0;
  let j = 0;

  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      lines.push({ kind: "same", text: a[i] ?? "" });
      unchanged += 1;
      i += 1;
      j += 1;
    } else if ((table[(i + 1) * width + j] ?? 0) >= (table[i * width + j + 1] ?? 0)) {
      lines.push({ kind: "removed", text: a[i] ?? "" });
      removed += 1;
      i += 1;
    } else {
      lines.push({ kind: "added", text: b[j] ?? "" });
      added += 1;
      j += 1;
    }
  }
  while (i < a.length) {
    lines.push({ kind: "removed", text: a[i] ?? "" });
    removed += 1;
    i += 1;
  }
  while (j < b.length) {
    lines.push({ kind: "added", text: b[j] ?? "" });
    added += 1;
    j += 1;
  }

  return {
    lines: lines.slice(0, RENDER_LIMIT),
    added,
    removed,
    unchanged,
    truncated: truncated || lines.length > RENDER_LIMIT,
  };
}
