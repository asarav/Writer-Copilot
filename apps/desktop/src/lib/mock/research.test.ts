import { beforeEach, describe, expect, it } from "vitest";
import type {
  DocumentSummary,
  EntitySummary,
  NarrativeEvent,
  ResearchNote,
  ResearchSource,
  SaveResearchNoteInput,
  SaveResearchSourceInput,
  Scene,
} from "@writer-copilot/contracts";
import { mockInvoke } from "@/lib/mock/mock-backend";

async function context() {
  const workspace = (await mockInvoke("get_workspace")) as { documents: DocumentSummary[] };
  const entities = (await mockInvoke("list_entities", {
    filter: { query: "", kind: null },
  })) as { items?: EntitySummary[] } | EntitySummary[];
  const entityList = Array.isArray(entities) ? entities : (entities.items ?? []);
  const scenes = (await mockInvoke("list_scenes", { documentId: null })) as Scene[];
  const events = (await mockInvoke("list_events")) as NarrativeEvent[];
  return {
    document: workspace.documents[0]!,
    entity: entityList.find((entry) => entry.status === "active")!,
    scene: scenes.find((entry) => !entry.archivedAt)!,
    event: events.find((entry) => !entry.archivedAt)!,
  };
}

function sourceInput(overrides: Partial<SaveResearchSourceInput> = {}): SaveResearchSourceInput {
  return {
    sourceId: null,
    title: "Harbour survey notes",
    sourceType: "archive",
    author: "Harbour Office",
    publisher: "Local records",
    url: "https://example.invalid/archive/survey",
    publishedLabel: "1892",
    accessedLabel: "2026-12-17",
    locator: "Box 4",
    summary: "Survey notes.",
    certainty: "likely",
    qualityNote: "Later transcription.",
    ...overrides,
  };
}

function noteInput(
  ctx: Awaited<ReturnType<typeof context>>,
  sourceId: string,
  overrides: Partial<SaveResearchNoteInput> = {},
): SaveResearchNoteInput {
  return {
    noteId: null,
    title: "Harbour light",
    question: "When was the light recorded?",
    finding: "The survey places a light on the quay.",
    intendedUse: "Ground the opening scene.",
    certainty: "possible",
    uncertainty: "The survey is a transcription.",
    sources: [{ sourceId, locator: "p. 12", excerpt: "A light was kept on the quay." }],
    links: [
      { kind: "document", id: ctx.document.id },
      { kind: "entity", id: ctx.entity.id },
      { kind: "scene", id: ctx.scene.id },
      { kind: "event", id: ctx.event.id },
    ],
    ...overrides,
  };
}

beforeEach(async () => {
  localStorage.clear();
  await mockInvoke("open_project", {
    path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
  });
});

describe("research mock parity", () => {
  it("seeds one source and note linked to a chapter, entity, and scene", async () => {
    const sources = (await mockInvoke("list_research_sources")) as ResearchSource[];
    const notes = (await mockInvoke("list_research_notes")) as ResearchNote[];
    expect(sources).toHaveLength(1);
    expect(notes).toHaveLength(1);
    expect(sources[0]!.linkedNoteCount).toBe(1);
    expect(notes[0]!.sources).toHaveLength(1);
    expect(notes[0]!.links.map((link) => link.kind).sort()).toEqual([
      "document",
      "entity",
      "scene",
    ]);
  });

  it("validates, saves, updates, preserves archived links, and archives", async () => {
    const ctx = await context();
    for (const invalid of [
      sourceInput({ title: " " }),
      sourceInput({ url: "x".repeat(2001) }),
      sourceInput({ sourceId: "missing" }),
    ]) {
      await expect(mockInvoke("save_research_source", { input: invalid })).rejects.toThrow();
    }
    const source = (await mockInvoke("save_research_source", {
      input: sourceInput(),
    })) as ResearchSource;
    expect(source.title).toBe("Harbour survey notes");
    expect(source.linkedNoteCount).toBe(0);

    for (const invalid of [
      noteInput(ctx, source.id, { title: " " }),
      noteInput(ctx, source.id, { finding: "x".repeat(8001) }),
      noteInput(ctx, source.id, {
        sources: [
          { sourceId: source.id, locator: "", excerpt: "" },
          { sourceId: source.id, locator: "", excerpt: "" },
        ],
      }),
      noteInput(ctx, source.id, {
        sources: [{ sourceId: "missing", locator: "", excerpt: "" }],
      }),
      noteInput(ctx, source.id, {
        links: [
          { kind: "document", id: ctx.document.id },
          { kind: "document", id: ctx.document.id },
        ],
      }),
      noteInput(ctx, source.id, { links: [{ kind: "scene", id: "missing" }] }),
    ]) {
      await expect(mockInvoke("save_research_note", { input: invalid })).rejects.toThrow();
    }

    const note = (await mockInvoke("save_research_note", {
      input: noteInput(ctx, source.id),
    })) as ResearchNote;
    expect(note.sources).toHaveLength(1);
    expect(note.links).toHaveLength(4);
    const sources = (await mockInvoke("list_research_sources")) as ResearchSource[];
    expect(sources.find((entry) => entry.id === source.id)?.linkedNoteCount).toBe(1);

    const updated = (await mockInvoke("save_research_note", {
      input: noteInput(ctx, source.id, {
        noteId: note.id,
        title: "Harbour light revised",
        links: [{ kind: "document", id: ctx.document.id }],
      }),
    })) as ResearchNote;
    expect(updated.title).toBe("Harbour light revised");
    expect(updated.links).toHaveLength(1);

    await mockInvoke("archive_research_source", { sourceId: source.id });
    const afterSourceArchive = (await mockInvoke("list_research_notes")) as ResearchNote[];
    const preserved = afterSourceArchive.find((entry) => entry.id === note.id)!;
    expect(preserved.sources[0]!.archived).toBe(true);
    await expect(
      mockInvoke("save_research_note", { input: noteInput(ctx, source.id) }),
    ).rejects.toThrow("active source");
    const preservedEdit = (await mockInvoke("save_research_note", {
      input: noteInput(ctx, source.id, { noteId: note.id }),
    })) as ResearchNote;
    expect(preservedEdit.sources[0]!.archived).toBe(true);

    await mockInvoke("archive_research_note", { noteId: note.id });
    const afterNoteArchive = (await mockInvoke("list_research_notes")) as ResearchNote[];
    expect(afterNoteArchive.some((entry) => entry.id === note.id)).toBe(false);
    await expect(mockInvoke("archive_research_note", { noteId: note.id })).rejects.toThrow(
      "already archived",
    );
    await expect(
      mockInvoke("save_research_note", {
        input: noteInput(ctx, source.id, { noteId: note.id }),
      }),
    ).rejects.toThrow("archived research note");
  });
});
