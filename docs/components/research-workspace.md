# Research Workspace Component Specification

- **Date:** 2026-12-17
- **Status:** delivered
- **Decisions:** ADR 0044, ADR 0007
- **Schema:** 27 (`research_sources`, `research_notes`, `research_note_sources`,
  `research_note_links`)

## Purpose

Keep author-entered research notes and sources with provenance and links to project records. The
workspace is offline by default. It never fetches web pages, calls a model or external provider,
sends telemetry, or changes the manuscript or canon.

## Surface

**Project desk → Research** is the eleventh tab, after **Themes & tone**. It has two sections:

- **Notes** (default): search, certainty filter, note cards with title, certainty badge
  (`Certainty: Possible`), source count, linked record chips, updated date, **Edit**, **Archive**,
  **Copy note**, **Show source: {title}** for each active linked source (switches to **Sources**
  and focuses that source card), and **Open chapter**, **Open entity**, **Open scene**, or
  **Open event** for active links. Archived targets show an archived label and no jump. `/`
  focuses the search field.
- **Sources**: search, source-type filter, source cards with title, type, author/publisher,
  certainty, linked note count, **Edit**, **Archive**, and **Copy citation**. URLs are shown as
  citation text only; the app never fetches or opens them automatically.

Empty states explain the offline boundary and link to **Terms**. Loading and error states are
explicit. The existing native view picker and Go to entries include Research.

## Dialogs

**Research note** and **Research source** dialogs use native form controls, inline validation,
a scrollable body with a sticky footer that keeps Save/Cancel visible and shows
`Press Ctrl/Cmd+Enter to save. Esc closes.`, `Ctrl/Cmd+Enter` save, Escape close, focus
management, and `aria-live` notices. A note dialog
selects linked sources with optional locator and excerpt, and links active chapters, scenes,
events, and entities. A source dialog records title, type, author, publisher, URL text, published
and accessed labels, locator, summary, certainty, and quality note. Certainty is the author's
judgment, not a score.

## Data and validation

- Source types: `book`, `article`, `website`, `interview`, `archive`, `other`.
- Certainty: `certain`, `likely`, `possible`, `speculative`, `disputed`.
- Bounds: source title 200, author/publisher 200, URL 2000, published/accessed labels 100,
  locator 1000, summary 4000, quality note 1000; note title 200, question 2000, finding 8000,
  intended use 1000, uncertainty 2000; note-source locator 500, excerpt 2000.
- Links: note to active `document`, `scene`, `event`, or `entity`; note to active source. Duplicate
  links are rejected. Archived records stay visible as archived labels and cannot be newly linked.
- Archive only; no hard delete. Audit events store ids only, never note or source bodies.

## Commands and audit

- `list_research_notes` → active notes with linked source snapshots (including archived flags) and
  linked record labels/archived flags.
- `save_research_note` → creates or updates a note and replaces its source and record links.
- `archive_research_note` → archives a note.
- `list_research_sources` → active sources with linked note counts.
- `save_research_source` → creates or updates a source.
- `archive_research_source` → archives a source; existing note links remain visible with an
  archived label.

Audit events: `research_note.created`, `research_note.updated`, `research_note.archived`,
`research_source.created`, `research_source.updated`, `research_source.archived`.

No model call, network request, URL fetch, secret, prompt/response body, manuscript edit, revision
write, or canon mutation is part of this component.
