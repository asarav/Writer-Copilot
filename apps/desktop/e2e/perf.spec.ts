import { writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

/**
 * Deterministic 130k-word editor baseline. This spec is opt-in so ordinary
 * end-to-end runs stay fast:
 *
 *   pnpm fixtures:manuscript
 *   PERF_BASELINE=1 pnpm --filter @writer-copilot/desktop exec playwright test e2e/perf.spec.ts
 *
 * Results are written to fixtures/generated/perf-results.json and summarized
 * in WORKLOG.md. The mock state is used so the measurement is repeatable.
 *
 * Typing during autosave: the spec waits for the save_draft promise to start,
 * then types while the mock holds that promise open for 1,500 ms. This samples
 * keystrokes that overlap an in-flight save instead of typing after it ends.
 */

interface CorpusChapter {
  id: string;
  title: string;
  wordCount: number;
  document: { type: "doc"; content: unknown[] };
}

interface Corpus {
  seed: number;
  targetWords: number;
  actualWords: number;
  chapterCount: number;
  wordsPerChapter: number;
  chapters: CorpusChapter[];
}

interface TimingResult {
  label: string;
  samples: number[];
  median: number;
  worst: number;
}

const corpusPath = path.resolve(process.cwd(), "../../fixtures/generated/130k-manuscript.json");

function stats(label: string, samples: number[]): TimingResult {
  const sorted = [...samples].sort((left, right) => left - right);
  return {
    label,
    samples,
    median: sorted[Math.floor(sorted.length / 2)] ?? 0,
    worst: sorted.at(-1) ?? 0,
  };
}

async function startTypingProbe(page: Page) {
  await page.evaluate(() => {
    const probe = { lastKey: 0, samples: [] as number[] };
    (window as unknown as { __typingProbe: typeof probe }).__typingProbe = probe;
    document.addEventListener(
      "keydown",
      (event) => {
        if (event.key.length === 1) probe.lastKey = performance.now();
      },
      true,
    );
    const editor = document.querySelector(".tiptap");
    if (!editor) return;
    new MutationObserver(() => {
      if (probe.lastKey) {
        probe.samples.push(performance.now() - probe.lastKey);
        probe.lastKey = 0;
      }
    }).observe(editor, { subtree: true, childList: true, characterData: true });
  });
}

async function collectTyping(page: Page, label: string): Promise<TimingResult> {
  const samples = await page.evaluate(() => {
    const probe = (window as unknown as { __typingProbe?: { samples: number[] } }).__typingProbe;
    const collected = probe ? [...probe.samples] : [];
    if (probe) probe.samples = [];
    return collected;
  });
  return stats(label, samples);
}

test.describe("130k-word baseline", () => {
  test.skip(!process.env.PERF_BASELINE, "Set PERF_BASELINE=1 to run the performance baseline.");

  test("measures typing, autosave, switching, history, and memory", async ({ page }) => {
    const corpus = JSON.parse((await import("node:fs")).readFileSync(corpusPath, "utf8")) as Corpus;
    const projectId = "perf-project";
    const bookId = "perf-book";
    const createdAt = new Date().toISOString();

    const revisions: Record<string, unknown[]> = {};
    const revisionContent: Record<string, string> = {};
    const documents = corpus.chapters.map((chapter, index) => {
      const revisionId = `revision-${index + 1}`;
      revisions[chapter.id] = [
        {
          id: revisionId,
          documentId: chapter.id,
          revisionNumber: 1,
          wordCount: chapter.wordCount,
          reason: "manual",
          contentHash: `hash-${index + 1}`,
          createdAt,
          isCurrent: true,
        },
      ];
      revisionContent[revisionId] = JSON.stringify(chapter.document);
      return {
        id: chapter.id,
        bookId,
        parentId: null,
        kind: "chapter",
        title: chapter.title,
        position: index,
        wordCount: chapter.wordCount,
        updatedAt: createdAt,
      };
    });

    const state = {
      version: 1,
      currentId: null,
      projects: [
        {
          id: projectId,
          name: "130k Manuscript",
          path: "~/Documents/Writer Copilot/130k Manuscript",
          schemaVersion: 1,
          createdAt,
          updatedAt: createdAt,
          lastOpenedAt: createdAt,
          listed: true,
          books: [
            {
              id: bookId,
              title: "Book One",
              position: 0,
              createdAt,
              updatedAt: createdAt,
            },
          ],
          documents,
          archived: [],
          revisions,
          revisionContent,
          snapshots: {},
          drafts: {},
        },
      ],
    };

    await page.addInitScript((mockState) => {
      window.localStorage.setItem("writer-copilot.mock.v1", JSON.stringify(mockState));
      window.localStorage.removeItem("writer-copilot.e2e");
    }, state);

    const loadStarted = Date.now();
    await page.goto("/");
    await page.getByRole("button", { name: /open 130k manuscript/i }).click();
    await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("Chapter One");
    const loadMs = Date.now() - loadStarted;

    await startTypingProbe(page);
    const editor = page.locator(".tiptap");
    await editor.click();
    await page.keyboard.press("Control+Home");
    await page.keyboard.type("Opening latency probe. ", { delay: 0 });
    const typingStart = await collectTyping(page, "typing-start");

    await page.evaluate(() => {
      const scroller = document.querySelector('main[aria-label="Manuscript"]');
      if (scroller) scroller.scrollTop = scroller.scrollHeight / 2;
    });
    await page.mouse.click(700, 500);
    await page.keyboard.type("Middle latency probe. ", { delay: 0 });
    const typingMiddle = await collectTyping(page, "typing-middle");

    await page.keyboard.press("Control+End");
    await page.keyboard.type("Closing latency probe. ", { delay: 0 });
    const typingEnd = await collectTyping(page, "typing-end");

    const autosaveStarted = Date.now();
    await page.keyboard.type("Autosave trigger. ", { delay: 0 });
    await expect(page.getByRole("status")).toContainText(/Unsaved changes/, { timeout: 5_000 });
    await expect(page.getByRole("status")).toContainText(/Draft saved/, { timeout: 15_000 });
    const autosaveMs = Date.now() - autosaveStarted;

    // Hold the save promise open at the mock bridge, then type while it is in
    // flight. The 1,500 ms hold is a test control, not production latency.
    await page.evaluate(() =>
      window.localStorage.setItem("writer-copilot.mock-save-delay-ms", "1500"),
    );
    await page.keyboard.type("Held autosave trigger. ", { delay: 0 });
    await expect(page.getByRole("status")).toContainText(/Saving draft/, { timeout: 5_000 });
    // Drop samples from the trigger keystrokes; keep only typing that overlaps
    // the held save promise.
    await collectTyping(page, "before-inflight-save");
    await page.keyboard.type("Typing while the save is in flight. ", { delay: 0 });
    const typingDuringAutosave = await collectTyping(page, "typing-during-autosave");
    await expect(page.getByRole("status")).toContainText(/Draft saved/, { timeout: 20_000 });
    await page.evaluate(() => window.localStorage.removeItem("writer-copilot.mock-save-delay-ms"));

    const switchStarted = Date.now();
    await page
      .getByRole("navigation", { name: "Manuscript" })
      .getByRole("button")
      .filter({ hasText: "Chapter Two" })
      .first()
      .click();
    await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("Chapter Two", {
      timeout: 20_000,
    });
    const switchMs = Date.now() - switchStarted;

    const historyStarted = Date.now();
    await page.getByRole("button", { name: /open history and snapshots/i }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    const historyMs = Date.now() - historyStarted;

    const heap = await page.evaluate(() => {
      const memory = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
      return memory ? Math.round(memory.usedJSHeapSize / 1024 / 1024) : null;
    });

    const result = {
      generatedAt: new Date().toISOString(),
      build: "vite dev",
      machine: {
        platform: os.platform(),
        release: os.release(),
        cpu: os.cpus()[0]?.model ?? "unknown",
        totalMemoryMb: Math.round(os.totalmem() / 1024 / 1024),
        node: process.version,
      },
      corpus: {
        seed: corpus.seed,
        targetWords: corpus.targetWords,
        actualWords: corpus.actualWords,
        chapterCount: corpus.chapterCount,
        wordsPerChapter: corpus.wordsPerChapter,
      },
      loadMs,
      typing: [typingStart, typingMiddle, typingEnd, typingDuringAutosave],
      autosaveMs,
      switchMs,
      historyMs,
      usedHeapMb: heap,
    };

    const output = path.resolve(process.cwd(), "../../fixtures/generated/perf-results.json");
    writeFileSync(output, `${JSON.stringify(result, null, 2)}\n`, "utf8");
    process.stdout.write(
      `${JSON.stringify({
        loadMs,
        typing: result.typing.map((entry) => ({
          label: entry.label,
          median: Number(entry.median.toFixed(2)),
          worst: Number(entry.worst.toFixed(2)),
          samples: entry.samples.length,
        })),
        autosaveMs,
        switchMs,
        historyMs,
        usedHeapMb: heap,
      })}\n`,
    );

    expect(typingStart.samples.length).toBeGreaterThan(0);
    expect(typingMiddle.samples.length).toBeGreaterThan(0);
    expect(typingEnd.samples.length).toBeGreaterThan(0);
    expect(typingDuringAutosave.samples.length).toBeGreaterThan(0);
  });
});
