import { EMPTY_DOCUMENT_JSON, nodeText, parseEditorDocument } from "@/lib/editor-content";
import { IpcError } from "@/lib/errors";

export const MAX_LABEL_CHARS = 200;
export const MAX_REVIEW_NOTE_CHARS = 1_000;

export interface MockRecordEvidence {
  id: string;
  documentId: string;
  revisionId: string;
  blockIndex: number;
  charStart: number | null;
  charEnd: number | null;
  excerpt: string;
  excerptHash: string;
  createdAt: string;
}

export interface EvidenceSourceProject {
  documents: Array<{ id: string }>;
  revisions: Record<string, Array<{ id: string }>>;
  revisionContent: Record<string, string>;
}

export function now(): string {
  return new Date().toISOString();
}

export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (character) =>
    (Number(character) ^ (Math.floor(Math.random() * 16) >> (Number(character) / 4))).toString(16),
  );
}

export function hashContent(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function blockTextAt(contentJson: string, index: number): string | null {
  const block = parseEditorDocument(contentJson).content?.[index];
  if (!block) return null;
  const text = nodeText(block).trim();
  return text || null;
}

export function optionalLabel(value: string | null | undefined, label: string): string | null {
  const text = value?.trim() ?? "";
  if (!text) return null;
  if ([...text].length > MAX_LABEL_CHARS) {
    throw new IpcError(
      "validation_error",
      `${label} must be ${MAX_LABEL_CHARS} characters or fewer.`,
    );
  }
  if ([...text].some((character) => /\p{Cc}/u.test(character))) {
    throw new IpcError("validation_error", `${label} must not contain control characters.`);
  }
  return text;
}

export function validateReviewNote(value: string | null | undefined): string {
  const note = value?.trim() ?? "";
  if ([...note].length > MAX_REVIEW_NOTE_CHARS) {
    throw new IpcError(
      "validation_error",
      `Review notes must be ${MAX_REVIEW_NOTE_CHARS} characters or fewer.`,
    );
  }
  if (
    [...note].some(
      (character) => /\p{Cc}/u.test(character) && character !== "\n" && character !== "\t",
    )
  ) {
    throw new IpcError(
      "validation_error",
      "The review note contains unsupported control characters.",
    );
  }
  return note;
}

export function evidenceFromInput(
  project: EvidenceSourceProject,
  input: {
    documentId: string;
    revisionId: string;
    blockIndex: number;
    charStart: number | null;
    charEnd: number | null;
  },
): MockRecordEvidence {
  const document = project.documents.find((entry) => entry.id === input.documentId);
  if (!document) {
    throw new IpcError("validation_error", "Choose an active document from this project.");
  }
  const revision = (project.revisions[document.id] ?? []).find(
    (entry) => entry.id === input.revisionId,
  );
  if (!revision) {
    throw new IpcError("validation_error", "Choose a committed revision from this project.");
  }
  const block = blockTextAt(
    project.revisionContent[revision.id] ?? EMPTY_DOCUMENT_JSON,
    input.blockIndex,
  );
  if (!block) {
    throw new IpcError("validation_error", "The selected source block no longer exists.");
  }
  const chars = [...block];
  const start = input.charStart ?? 0;
  const end = input.charEnd ?? chars.length;
  if (start > end || end > chars.length) {
    throw new IpcError("validation_error", "The evidence range is outside the selected block.");
  }
  const excerpt = chars.slice(start, end).join("");
  if (!excerpt.trim()) {
    throw new IpcError("validation_error", "The evidence range is empty.");
  }
  return {
    id: newId(),
    documentId: document.id,
    revisionId: revision.id,
    blockIndex: input.blockIndex,
    charStart: input.charStart,
    charEnd: input.charEnd,
    excerpt,
    excerptHash: hashContent(excerpt),
    createdAt: now(),
  };
}

export function sameEvidenceAnchor(left: MockRecordEvidence, right: MockRecordEvidence): boolean {
  return (
    left.documentId === right.documentId &&
    left.revisionId === right.revisionId &&
    left.blockIndex === right.blockIndex &&
    left.charStart === right.charStart &&
    left.charEnd === right.charEnd
  );
}
