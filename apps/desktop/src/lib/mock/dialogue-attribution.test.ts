import { describe, expect, it } from "vitest";
import type { ListDialogueAttributionsInput } from "@writer-copilot/contracts";
import {
  listMockDialogue,
  resolveMockDialogueAttribution,
  scanMockDialogue,
  type DialogueEntity,
  type DialogueProject,
} from "@/lib/mock/dialogue-attribution";

function document(content: unknown) {
  return JSON.stringify({ type: "doc", content });
}

function paragraph(text: string) {
  return { type: "paragraph", content: text ? [{ type: "text", text }] : [] };
}

function character(
  id: string,
  name: string,
  aliases: string[] = [],
  status: "active" | "archived" = "active",
): DialogueEntity {
  return {
    id,
    name,
    kind: "character",
    description: "",
    status,
    aliases: aliases.map((alias) => ({ name: alias })),
  };
}

function project(content: unknown, entities: DialogueEntity[] = []): DialogueProject {
  const timestamp = new Date().toISOString();
  return {
    documents: [
      {
        id: "doc-1",
        bookId: "book-1",
        parentId: null,
        kind: "chapter",
        title: "The harbour",
        position: 0,
        wordCount: 20,
        updatedAt: timestamp,
      },
    ],
    archived: [],
    revisions: {
      "doc-1": [
        {
          id: "rev-1",
          documentId: "doc-1",
          revisionNumber: 1,
          wordCount: 20,
          reason: "manual",
          contentHash: "hash",
          createdAt: timestamp,
          isCurrent: true,
        },
      ],
    },
    revisionContent: { "rev-1": document(content) },
    entities,
    dialogueAttributions: [],
  };
}

function list(value: DialogueProject, input: Partial<ListDialogueAttributionsInput> = {}) {
  return listMockDialogue(value, {
    status: null,
    documentId: null,
    limit: 50,
    offset: 0,
    ...input,
  });
}

describe("mock dialogue attribution", () => {
  it("classifies quotes, confirms, rejects, and preserves decisions on rescan", () => {
    const value = project(
      [
        paragraph("Mara said to Elin, “Wait.”"),
        paragraph("“Go,” Elin replied."),
        paragraph("“No one spoke.”"),
      ],
      [character("mara", "Mara"), character("elin", "Elin")],
    );

    const scan = scanMockDialogue(value);
    expect(scan.documentsScanned).toBe(1);
    expect(scan.attributionsCreated).toBe(3);
    expect(scan.unattributed).toBe(1);

    const all = list(value);
    expect(all.total).toBe(3);
    expect(all.counts.candidate).toBe(2);
    expect(all.counts.unattributed).toBe(1);
    const wait = all.items.find((item) => item.quoteText.includes("Wait"))!;
    expect(wait.status).toBe("candidate");
    expect(wait.tagPosition).toBe("before");
    expect(wait.addresseeEntityId).toBe("elin");

    const confirmed = resolveMockDialogueAttribution(value, {
      attributionId: wait.id,
      action: "confirm",
      speakerEntityId: "mara",
      addresseeEntityId: "elin",
      note: "Confirmed in a test.",
    });
    expect(confirmed.status).toBe("confirmed");
    expect(confirmed.speakerName).toBe("Mara");
    expect(confirmed.reviewedAt).not.toBeNull();

    const unattributed = all.items.find((item) => item.status === "unattributed")!;
    const rejected = resolveMockDialogueAttribution(value, {
      attributionId: unattributed.id,
      action: "reject",
      speakerEntityId: null,
      addresseeEntityId: null,
      note: null,
    });
    expect(rejected.status).toBe("rejected");
    expect(() =>
      resolveMockDialogueAttribution(value, {
        attributionId: unattributed.id,
        action: "confirm",
        speakerEntityId: "mara",
        addresseeEntityId: null,
        note: null,
      }),
    ).toThrow(/final/);

    const rescan = scanMockDialogue(value);
    expect(rescan.attributionsCreated).toBe(0);
    expect(rescan.attributionsUpdated).toBe(1);
    const after = list(value);
    expect(after.counts.confirmed).toBe(1);
    expect(after.counts.rejected).toBe(1);
    expect(after.counts.candidate).toBe(1);
  });

  it("marks shared names ambiguous and uses only active character aliases", () => {
    const value = project(
      [
        paragraph("Mara said, “Wait.”"),
        paragraph("“Stay,” the keeper replied."),
        paragraph("“Go,” Ghost replied."),
      ],
      [
        character("mara-1", "Mara"),
        character("mara-2", "Mara", ["the keeper"]),
        character("ghost", "Ghost", [], "archived"),
      ],
    );
    const scan = scanMockDialogue(value);
    expect(scan.ambiguous).toBe(1);
    expect(scan.unattributed).toBe(1);
    const all = list(value);
    const shared = all.items.find((item) => item.quoteText.includes("Wait"))!;
    expect(shared.status).toBe("ambiguous");
    expect(shared.candidates).toHaveLength(2);
    const alias = all.items.find((item) => item.quoteText.includes("Stay"))!;
    expect(alias.status).toBe("candidate");
    expect(alias.candidates[0]?.entityId).toBe("mara-2");
    expect(alias.candidates[0]?.matchKind).toBe("alias");
    expect(alias.explanation).toContain("the keeper");
  });

  it("keeps title abbreviations inside a tag clause", () => {
    const value = project(
      [paragraph("The sea had other plans. Mrs. Bennet said to Mr. Bennet, “Netherfield is let.”")],
      [character("mrs-bennet", "Mrs. Bennet"), character("mr-bennet", "Mr. Bennet")],
    );
    scanMockDialogue(value);
    const item = list(value).items[0]!;
    expect(item.status).toBe("candidate");
    expect(item.candidates[0]?.entityId).toBe("mrs-bennet");
    expect(item.addresseeEntityId).toBe("mr-bennet");
  });

  it("rejects stale revisions, inactive speakers, and self addressees", () => {
    const value = project([paragraph("“Wait.” Mara said.")], [character("mara", "Mara")]);
    scanMockDialogue(value);
    const item = list(value).items[0]!;
    expect(() =>
      resolveMockDialogueAttribution(value, {
        attributionId: item.id,
        action: "confirm",
        speakerEntityId: "mara",
        addresseeEntityId: "mara",
        note: null,
      }),
    ).toThrow(/different from the speaker/);

    value.entities[0]!.status = "archived";
    expect(() =>
      resolveMockDialogueAttribution(value, {
        attributionId: item.id,
        action: "confirm",
        speakerEntityId: "mara",
        addresseeEntityId: null,
        note: null,
      }),
    ).toThrow(/active character/);
    value.entities[0]!.status = "active";

    value.revisions["doc-1"] = [
      {
        id: "rev-2",
        documentId: "doc-1",
        revisionNumber: 2,
        wordCount: 4,
        reason: "manual",
        contentHash: "hash2",
        createdAt: new Date().toISOString(),
        isCurrent: true,
      },
      ...value.revisions["doc-1"]!,
    ];
    expect(() =>
      resolveMockDialogueAttribution(value, {
        attributionId: item.id,
        action: "confirm",
        speakerEntityId: "mara",
        addresseeEntityId: null,
        note: null,
      }),
    ).toThrow(/older revision/);
    const rescan = scanMockDialogue(value);
    expect(rescan.attributionsRemoved).toBe(1);
    expect(list(value).total).toBe(0);
  });

  it("paginates, counts long and unclosed quotes, and skips archived documents", () => {
    const blocks = Array.from({ length: 55 }, (_, index) =>
      paragraph(`“Line ${index}.” Mara said.`),
    );
    blocks.push(paragraph(`“${"word ".repeat(120)}” Mara said.`));
    blocks.push(paragraph("“Unclosed dialogue"));
    const value = project(blocks, [character("mara", "Mara")]);
    const scan = scanMockDialogue(value);
    expect(scan.longQuotesSkipped).toBe(1);
    expect(scan.unclosedQuotesSkipped).toBe(1);
    expect(list(value).items).toHaveLength(50);
    expect(list(value).total).toBe(55);
    expect(list(value, { limit: 100, offset: 50 }).items).toHaveLength(5);
    expect(list(value, { status: "candidate", limit: 10 }).total).toBe(55);

    value.archived = [
      {
        document: value.documents[0]!,
        bookTitle: "Book One",
        archivedAt: new Date().toISOString(),
      },
    ];
    value.documents = [];
    const archivedScan = scanMockDialogue(value);
    expect(archivedScan.skippedArchivedDocuments).toBe(1);
    expect(list(value).total).toBe(0);
  });
});
