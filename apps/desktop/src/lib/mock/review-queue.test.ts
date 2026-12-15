import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  DialogueAttribution,
  EntityMention,
  ReviewQueueResponse,
  SceneEventProposal,
} from "@writer-copilot/contracts";

type Invoke = (command: string, args?: unknown) => Promise<unknown>;

let invoke: Invoke;

const paragraph = (text: string) => ({
  type: "paragraph",
  content: text ? [{ type: "text", text }] : [],
});

const heading = (text: string) => ({
  type: "heading",
  attrs: { level: 2 },
  content: [{ type: "text", text }],
});

async function freshBackend() {
  vi.resetModules();
  localStorage.clear();
  const module = await import("@/lib/mock/mock-backend");
  invoke = module.mockInvoke;
}

async function seed() {
  await invoke("open_project", {
    path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
  });
  const workspace = (await invoke("get_workspace")) as {
    documents: Array<{ id: string }>;
  };
  const chapter = workspace.documents[0];
  if (!chapter) throw new Error("The demo project should contain a chapter.");
  const loaded = (await invoke("load_document", { documentId: chapter.id })) as {
    revisionId: string;
  };
  await invoke("create_entity", {
    input: { name: "Mara", kind: "character", description: null },
  });
  await invoke("create_entity", {
    input: { name: "Elin", kind: "character", description: null },
  });
  await invoke("commit_revision", {
    input: {
      documentId: chapter.id,
      contentJson: JSON.stringify({
        type: "doc",
        content: [
          heading("The harbour"),
          paragraph("Mara said to Elin, “Wait.”"),
          paragraph("At dawn, Mara arrived at the harbour."),
          paragraph("***"),
          paragraph("The gulls went quiet."),
        ],
      }),
      baseRevisionId: loaded.revisionId,
      reason: "manual",
    },
  });
  await invoke("scan_entity_mentions");
  await invoke("scan_scene_event_proposals");
  await invoke("scan_dialogue_attributions");
  return chapter.id;
}

async function queue(input: Partial<Record<string, unknown>> = {}) {
  return (await invoke("list_review_queue", {
    input: {
      kinds: [],
      status: null,
      documentId: null,
      olderThanDays: null,
      limit: 50,
      offset: 0,
      ...input,
    },
  })) as ReviewQueueResponse;
}

describe("mock review queue", () => {
  beforeEach(async () => {
    await freshBackend();
  });

  it("lists all derived kinds with shared statuses and full payloads", async () => {
    await seed();
    const all = await queue();
    expect(all.total).toBeGreaterThanOrEqual(4);
    expect(all.counts.needsReview).toBe(all.total);
    expect(all.counts.ambiguous).toBe(0);

    const kinds = new Set(all.items.map((item) => item.kind));
    expect(kinds).toContain("mention");
    expect(kinds).toContain("scene");
    expect(kinds).toContain("event");
    expect(kinds).toContain("dialogue");

    for (const item of all.items) {
      if (item.kind === "mention") {
        expect((item.mention as EntityMention).id).toBe(item.id);
        expect(item.proposal).toBeNull();
      } else if (item.kind === "scene" || item.kind === "event") {
        expect((item.proposal as SceneEventProposal).id).toBe(item.id);
        expect(item.mention).toBeNull();
      } else {
        expect((item.dialogue as DialogueAttribution).id).toBe(item.id);
        expect(item.proposal).toBeNull();
      }
    }
  });

  it("filters by kind, status, document, and age with independent counts", async () => {
    await seed();
    const all = await queue();
    const dialogue = all.items.find((item) => item.kind === "dialogue");
    expect(dialogue?.dialogue).not.toBeNull();
    const speaker = dialogue?.dialogue?.candidates[0]?.entityId;
    expect(speaker).toBeTruthy();
    await invoke("resolve_dialogue_attribution", {
      input: {
        attributionId: dialogue!.id,
        action: "confirm",
        speakerEntityId: speaker,
        addresseeEntityId: null,
        note: "Confirmed in a test.",
      },
    });

    const confirmed = await queue({ status: "confirmed" });
    expect(confirmed.total).toBe(1);
    expect(confirmed.counts.confirmed).toBe(1);
    expect(confirmed.counts.needsReview).toBe(all.total - 1);

    const scenes = await queue({ kinds: ["scene"] });
    expect(scenes.total).toBeGreaterThan(0);
    expect(scenes.items.every((item) => item.kind === "scene")).toBe(true);

    const missing = await queue({ documentId: "missing-document" });
    expect(missing.total).toBe(0);

    const fresh = await queue({ olderThanDays: 0 });
    expect(fresh.total).toBe(all.total);

    await expect(queue({ olderThanDays: 3651 })).rejects.toThrow(/3650/);
  });

  it("maps ambiguous records and keeps them in needs review", async () => {
    await freshBackend();
    await invoke("open_project", {
      path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
    });
    const workspace = (await invoke("get_workspace")) as {
      documents: Array<{ id: string }>;
    };
    const chapter = workspace.documents[0];
    if (!chapter) throw new Error("The demo project should contain a chapter.");
    const loaded = (await invoke("load_document", { documentId: chapter.id })) as {
      revisionId: string;
    };
    await invoke("create_entity", {
      input: { name: "Mara", kind: "character", description: null },
    });
    await invoke("create_entity", {
      input: { name: "Mara", kind: "character", description: null },
    });
    await invoke("commit_revision", {
      input: {
        documentId: chapter.id,
        contentJson: JSON.stringify({
          type: "doc",
          content: [paragraph("Mara said, “Wait.”"), paragraph("Mara waited.")],
        }),
        baseRevisionId: loaded.revisionId,
        reason: "manual",
      },
    });
    await invoke("scan_entity_mentions");
    await invoke("scan_dialogue_attributions");

    const all = await queue();
    expect(all.counts.ambiguous).toBeGreaterThan(0);
    expect(all.counts.needsReview).toBeGreaterThanOrEqual(all.counts.ambiguous);

    const ambiguous = await queue({ status: "ambiguous" });
    expect(ambiguous.total).toBe(all.counts.ambiguous);
    expect(ambiguous.items.every((item) => item.status === "ambiguous")).toBe(true);

    const pending = await queue({ status: "needsReview" });
    expect(pending.total).toBe(all.counts.needsReview);
    expect(pending.items.some((item) => item.status === "ambiguous")).toBe(true);
  });

  it("excludes archived chapters and paginates", async () => {
    const documentId = await seed();
    const first = await queue({ limit: 1 });
    expect(first.items).toHaveLength(1);
    expect(first.total).toBeGreaterThan(1);
    const second = await queue({ limit: 1, offset: 1 });
    expect(second.items).toHaveLength(1);
    expect(second.items[0]?.id).not.toBe(first.items[0]?.id);

    await invoke("archive_document", { documentId });
    const archived = await queue();
    expect(archived.items.every((item) => item.documentId !== documentId)).toBe(true);
  });
});
