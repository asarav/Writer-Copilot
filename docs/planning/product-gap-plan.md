# Product Gap Plan

- **Date:** 2026-12-16
- **Scope:** Close the main gaps from [product-assessment.md](product-assessment.md)
- **Decisions:** ADR 0034, ADR 0035, ADR 0036, ADR 0037

## Stages

1. **Project archive and DOCX export (ADR 0034):** `.coauthorarchive` ZIP with manifest, SQLite backup,
   referenced revisions, imports, and visual assets with SHA-256 checks; preview and staged
   import with no overwrite; missing asset health; deterministic DOCX export.
2. **Offline editorial signals (ADR 0035):** schema 22 signals for long paragraphs, long
   sentences, repeated openings, possible filler phrases, and chapter metrics; scan/list/resolve
   commands; Review-tab surface with source jumps and intentional/dismiss actions; honest
   no-AI-by-default copy. No model provider calls.
3. **Global record search and learning:** read-only `search_records` over active structured
   records (not manuscript bodies), integrated into the Go to palette; dismissible Start here
   card in Overview; Terms glossary for canon, rights, frame, evidence, review, and signal.
4. **Batch review (ADR 0036):** batch resolve for shared queue and continuity with per-item
   outcomes, skip reasons, normal plus batch audit, no schema change, confirmation and results UI.
5. **Project lifecycle and chapter split (ADR 0037):** rename, duplicate, archive/restore,
   relocation; chapter split at a top-level block boundary with preview, append-only revisions,
   preserved block IDs, and no data loss.

## Deliberately out of scope

PDF/EPUB (Publication Studio), model or generative AI (ADR 0007 fixes the provider and consent
boundary; no provider or consent UI is implemented), freeform board layout, and native Windows
smoke/performance CI. These remain in [deferred-work.md](deferred-work.md) with updated triggers.

## Verification

Rust tests for archive/import/DOCX, editorial signals and schema 22, record search, batch review,
lifecycle, and chapter split; mock parity; RTL and Playwright coverage; axe at 1440×1000,
1280×800, and 760×900; `pnpm check`, `pnpm contracts:check`, `pnpm build`, `pnpm test:e2e`,
`pnpm test:a11y`.
