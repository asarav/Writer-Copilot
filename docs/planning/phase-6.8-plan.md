# Phase 6.8 Plan: Provenance-Backed Research Workspace

- **Date:** 2026-12-17
- **Status:** delivered
- **Decisions:** ADR 0044, ADR 0007
- **Schema:** 27 (`0027_research_workspace.sql`); project manifest stays 1
- **Surface:** **Project desk → Research** with **Notes** and **Sources** sections

## Scope and acceptance criteria

1. Add an offline, author-entered research workspace. No web retrieval, URL fetch, external
   provider, telemetry, automatic manuscript/canon edit, or automatic external navigation exists.
   Stored URLs are citation text only.
2. Schema 27 adds `research_sources`, `research_notes`, `research_note_sources`, and
   `research_note_links` with bounded text checks, enum checks, cascade links, and indexes. Schema
   26 projects upgrade with a pre-migration backup; existing rows and indexes are preserved.
3. Sources store title, type, author, publisher, URL text, published/accessed labels, locator,
   summary, certainty, quality note, archive time, and timestamps. Notes store title, question,
   finding, intended use, certainty, uncertainty, archive time, and timestamps.
4. Notes link to sources with optional locator and excerpt, and to active `document`, `scene`,
   `event`, or `entity` records. Archived records stay visible as archived labels and cannot be
   newly linked. Archive only; no hard delete.
5. Commands: `list_research_notes`, `save_research_note`, `archive_research_note`,
   `list_research_sources`, `save_research_source`, `archive_research_source`. Validation covers
   bounds, enums, cross-project ids, active targets, duplicate links, and archived records. Audit
   events store ids only.
6. **Research** is the eleventh Project desk tab, after **Themes & tone**, with **Notes** (default)
   and **Sources** sections. Notes show title, certainty, source count, linked record chips,
   updated date, Edit/Archive, Copy note, **Show source** (renamed from Open source in Phase 8.1)
   for active linked sources (switches to **Sources** and focuses that source), and Open
   chapter/entity/scene/event for active links.
   Sources show title, type, author/publisher, certainty, linked note count, Edit/Archive, and Copy
   citation. Search and certainty/type filters are included.
7. Dialogs use native controls, clear validation, `Ctrl/Cmd+Enter` save, Escape close, focus
   management, and `aria-live` notices. Empty states explain offline behavior and link to Terms.
   Terms gains **Research note** and **Source** entries.
8. Rust, mock parity, RTL, Playwright, and axe tests cover schema, validation, CRUD, filters, links,
   copy, archive, and the author flow. The five gates stay green.

## Schema 27

`0027_research_workspace.sql` creates four tables and their indexes. `Database::open` disables
foreign keys only while migrations run, re-enables them, and fails if `PRAGMA foreign_key_check`
returns any row. `LATEST_SCHEMA_VERSION` becomes 27. The browser mock normalizes schema 26 state to
27 and seeds one sample source and note linked to a chapter, entity, and scene.

## Verification

- Rust: fresh schema 27; schema 26→27 upgrade preserves data and indexes; pre-migration backup;
  validation bounds/enums/cross-project/active targets/duplicates/archive; audit ids only; no
  manuscript or canon mutation.
- Mock: deterministic seed, schema normalization, CRUD, filters, links, archive, validation.
- RTL: Research sections, dialogs, filters, copy, links, archive, empty/error states, keyboard save.
- Playwright: create source and note, link source and records, open linked chapter/entity/scene/
  event, copy citation/note, archive, and verify no external requests or console errors.
- axe: Research Notes, Sources, and dialogs at 1440×1000, 1280×800, and 760×900.
- Gates: `pnpm check`, `pnpm contracts:check`, `pnpm build`, `pnpm test:e2e`, `pnpm test:a11y`.
