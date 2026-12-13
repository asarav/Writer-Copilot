---
name: perf-130k
description: Generate the deterministic large-manuscript corpus and measure editor, autosave, switching, and memory performance at 130k words.
---

# Performance at 130k words

Use before claiming editor performance, after changing the editor data flow, or when adding a
feature that touches the whole document.

## Corpus

```sh
pnpm fixtures:manuscript
```

This writes a deterministic corpus under `fixtures/generated/` (ignored by git). Use the same seed
and word count when comparing runs. Do not commit generated corpora or user manuscripts.

## What to measure

- Keystroke-to-paint latency in the editor at the start, middle, and end of a long chapter.
- Typing latency while the autosave debounce fires.
- Document switch time, including the commit-before-switch path.
- Initial project and document load time.
- Memory after 10 minutes of editing and after switching chapters.
- History drawer open time with many revisions; diff time for large documents.

## Method

1. Record the build mode (`dev` or release), machine, OS, and corpus settings.
2. Warm up, then take at least five runs; report median and worst case, not the best run.
3. Use Playwright tracing or browser performance marks for repeatable client measurements. Use
   Criterion for Rust-side parsing, hashing, and revision I/O.
4. Compare against the previous commit, not an absolute memory of "fast".
5. Record the result in `WORKLOG.md` with the exact command and corpus seed.

## Guardrails

- Do not block typing on autosave, revision commits, diff computation, or disk I/O.
- Keep the editor from re-rendering the whole manuscript on every keystroke.
- Do not move the authoritative document into a single React state object or localStorage.
- Do not optimize by weakening durability: no fire-and-forget writes, no skipped fsync where
  atomic replace matters, no unbounded diff.

## Exit criteria

- No visible typing stall at 130k words on the reference Windows machine.
- Autosave does not cause dropped keystrokes or cursor jumps.
- Switching chapters completes predictably and preserves the draft/commit contract.
- Results are recorded, including regressions and the next known bottleneck.
