import { describe, expect, it } from "vitest";
import {
  createMockAdvisoryNotes,
  listMockAdvisoryNotes,
  mockTextHash,
  parseMockAdvisoryNotes,
} from "@/lib/mock/advisory-notes";
import type { ContextPackage } from "@writer-copilot/contracts";

describe("mock advisory note parity", () => {
  it("parses tolerant structured notes and strips citation tokens", () => {
    const notes = parseMockAdvisoryNotes(
      "NOTE: Pace\nOBSERVATION: The harbour opens the chapter [C1].\nSUGGESTION: Ask what the reader learns [C2].\nSOURCES: [C1], [C2], [C9]\n\n**NOTE:** Second\n**OBSERVATION:** More detail [C3].\n**SOURCES:** [C3]",
      "Fallback",
    );
    expect(notes).toHaveLength(2);
    expect(notes[0]!.title).toBe("Pace");
    expect(notes[0]!.observation).not.toContain("[C1]");
    expect(notes[0]!.labels).toEqual(["C1", "C2", "C9"]);
    expect(notes[1]!.title).toBe("Second");
  });

  it("parses creative fields, defaults missing fields, and strips citations", () => {
    const notes = parseMockAdvisoryNotes(
      "**note:** Lantern quay [C1]\n**dimension:** Creative combinations [C1]\n**observation:** A local combination [C1].\n**suggestion:** Ask what is deliberate.\n**alternatives:** Keep it warm, or make it a warning [C2].\n**uncertainty:** Limited to this chapter.\n**sources:** [C1], [C2]\n\nNOTE: Missing fields\nOBSERVATION: One point [C1].\nSOURCES: [C1]",
      "Fallback",
      "explore_creative_angles",
    );
    expect(notes).toHaveLength(2);
    expect(notes[0]!.dimension).toBe("Creative combinations");
    expect(notes[0]!.alternatives).toContain("Keep it warm");
    expect(notes[0]!.alternatives).not.toContain("[C2]");
    expect(notes[0]!.uncertainty).toBe("Limited to this chapter.");
    expect(notes[0]!.labels).toEqual(["C1", "C2"]);
    expect(notes[1]!.dimension).toBe("Not stated by the model");
    expect(notes[1]!.alternatives).toBe("Not stated by the model");
    expect(notes[1]!.uncertainty).toBe("Not stated by the model");
    const old = parseMockAdvisoryNotes("NOTE: Old\nOBSERVATION: Point [C1].\nSOURCES: [C1]", "Old");
    expect(old[0]!.dimension).toBeNull();
    expect(old[0]!.alternatives).toBeNull();
    expect(old[0]!.uncertainty).toBeNull();
  });

  it("falls back to one plain note and handles empty citations", () => {
    const notes = parseMockAdvisoryNotes("Plain summary without labels.", "Summary");
    expect(notes).toHaveLength(1);
    expect(notes[0]!.title).toBe("Summary");
    expect(notes[0]!.labels).toEqual([]);
  });

  it("anchors manuscript blocks and detects stale revisions", () => {
    const content = "NOTE: Opening\nOBSERVATION: One line [C1].\nSUGGESTION: None\nSOURCES: [C1]";
    const scope = {
      sections: [
        {
          entries: [
            {
              id: "entry-1",
              kind: "manuscript_block",
              title: "Chapter One · Block 1",
              content: "The harbour was quiet.",
              source: {
                documentId: "doc-1",
                documentTitle: "Chapter One",
                revisionId: "rev-1",
                revisionNumber: 1,
                blockIndex: 0,
                charStart: 0,
                charEnd: 22,
                recordId: null,
                recordKind: null,
              },
            },
          ],
        },
      ],
    } as unknown as ContextPackage;
    const notes = createMockAdvisoryNotes({
      projectId: "project-1",
      runId: "run-1",
      suggestionId: "suggestion-1",
      templateId: "revision_questions",
      templateVersion: 2,
      content,
      contextPackage: scope,
      now: "2026-12-16T00:00:00.000Z",
      newId: (() => {
        let counter = 0;
        return () => `id-${++counter}`;
      })(),
      fallbackTitle: "Fallback",
    });
    expect(notes).toHaveLength(1);
    expect(notes[0]!.anchors[0]!.excerptHash).toBe(mockTextHash("The harbour was quiet."));
    const project = { advisoryNotes: notes };
    const current = listMockAdvisoryNotes(project, {
      documentActive: () => true,
      currentRevisionId: () => "rev-1",
      blockText: () => "The harbour was quiet.",
      recordActive: () => true,
    });
    expect(current.notes[0]!.anchors[0]!.state).toBe("current");
    const stale = listMockAdvisoryNotes(project, {
      documentActive: () => true,
      currentRevisionId: () => "rev-2",
      blockText: () => "Changed.",
      recordActive: () => true,
    });
    expect(stale.notes[0]!.anchors[0]!.state).toBe("stale");
    expect(stale.notes[0]!.anchors[0]!.staleReason).toContain("chapter changed");
  });
});
