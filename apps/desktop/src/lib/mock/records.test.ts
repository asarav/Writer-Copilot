import { describe, expect, it } from "vitest";
import { EMPTY_DOCUMENT_JSON } from "@/lib/editor-content";
import {
  blockTextAt,
  evidenceFromInput,
  hashContent,
  newId,
  now,
  optionalLabel,
  sameEvidenceAnchor,
  validateReviewNote,
} from "@/lib/mock/records";

const project = (content: string) => ({
  documents: [{ id: "doc-1" }],
  revisions: { "doc-1": [{ id: "rev-1" }] },
  revisionContent: { "rev-1": content },
});

describe("shared mock record helpers", () => {
  it("keeps deterministic ids, timestamps, hashes, and block text", () => {
    expect(newId()).toEqual(expect.any(String));
    expect(now()).toEqual(expect.any(String));
    expect(hashContent("The tide went out.")).toBe(hashContent("The tide went out."));
    expect(hashContent("The tide went out.")).not.toBe(hashContent("The tide came in."));
    expect(blockTextAt(EMPTY_DOCUMENT_JSON, 0)).toBeNull();
  });

  it("trims optional labels and review notes with stable validation messages", () => {
    expect(optionalLabel(null, "Valid from")).toBeNull();
    expect(optionalLabel("  before the storm  ", "Valid from")).toBe("before the storm");
    expect(() => optionalLabel("x".repeat(201), "Valid from")).toThrow(
      "Valid from must be 200 characters or fewer.",
    );
    expect(() => optionalLabel("bad\u0007label", "Valid from")).toThrow(
      "Valid from must not contain control characters.",
    );
    expect(validateReviewNote(null)).toBe("");
    expect(validateReviewNote("  checked\nagainst notes\t ")).toBe("checked\nagainst notes");
    expect(() => validateReviewNote("x".repeat(1_001))).toThrow(
      "Review notes must be 1000 characters or fewer.",
    );
    expect(() => validateReviewNote("bad\u0007note")).toThrow(
      "The review note contains unsupported control characters.",
    );
  });

  it("builds evidence from source anchors and compares anchors structurally", () => {
    const document = {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "The harbour closed." }] }],
    };
    const evidence = evidenceFromInput(project(JSON.stringify(document)), {
      documentId: "doc-1",
      revisionId: "rev-1",
      blockIndex: 0,
      charStart: 4,
      charEnd: 11,
    });
    expect(evidence.excerpt).toBe("harbour");
    expect(evidence.excerptHash).toBe(hashContent("harbour"));
    expect(
      sameEvidenceAnchor(evidence, {
        ...evidence,
        id: "different-id",
        excerpt: "ignored",
        excerptHash: "ignored",
        createdAt: "ignored",
      }),
    ).toBe(true);
    expect(sameEvidenceAnchor(evidence, { ...evidence, charEnd: 12 })).toBe(false);

    expect(() =>
      evidenceFromInput(project(JSON.stringify(document)), {
        documentId: "missing",
        revisionId: "rev-1",
        blockIndex: 0,
        charStart: null,
        charEnd: null,
      }),
    ).toThrow("Choose an active document from this project.");
    expect(() =>
      evidenceFromInput(project(JSON.stringify(document)), {
        documentId: "doc-1",
        revisionId: "missing",
        blockIndex: 0,
        charStart: null,
        charEnd: null,
      }),
    ).toThrow("Choose a committed revision from this project.");
    expect(() =>
      evidenceFromInput(project(JSON.stringify(document)), {
        documentId: "doc-1",
        revisionId: "rev-1",
        blockIndex: 9,
        charStart: null,
        charEnd: null,
      }),
    ).toThrow("The selected source block no longer exists.");
    expect(() =>
      evidenceFromInput(project(JSON.stringify(document)), {
        documentId: "doc-1",
        revisionId: "rev-1",
        blockIndex: 0,
        charStart: 0,
        charEnd: 999,
      }),
    ).toThrow("The evidence range is outside the selected block.");
    expect(() =>
      evidenceFromInput(project(JSON.stringify(document)), {
        documentId: "doc-1",
        revisionId: "rev-1",
        blockIndex: 0,
        charStart: 0,
        charEnd: 0,
      }),
    ).toThrow("The evidence range is empty.");
  });
});
