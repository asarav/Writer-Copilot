# ADR 0044: Provenance-Backed Research Workspace

- **Date:** 2026-12-17
- **Status:** accepted
- **Requirements:** PR-003, PR-008, PR-009; Phase 6.8 in
  [`phase-6-rest-plan.md`](../planning/phase-6-rest-plan.md)

## Context

Phases 6.1–6.3 and 6.5–6.7 give authors a deterministic brief, scoped context preview, opt-in local
drafts, cited advisory notes, prose/style checks, and creative analysis. Authors still need a
place to keep their own research notes and sources with provenance and links to project records.
That work must stay offline by default. Web retrieval, external research providers, URL fetching,
and automatic external navigation are out of scope until ADR 0007 consent, license review, and a
retrieval security design exist.

## Decision

1. **Add an offline research workspace.** A new **Research** Project desk tab holds author-entered
   **Notes** and **Sources**. It adds no web retrieval, URL fetch, external provider, telemetry,
   automatic manuscript or canon edit, or automatic external navigation. A stored URL is citation
   text only.
2. **Schema 27 stores notes, sources, and links.** Migration `0027_research_workspace.sql` adds
   `research_sources`, `research_notes`, `research_note_sources`, and `research_note_links` with
   bounded text checks, enum checks, cascade links, and indexes for project/archive, source type,
   note/source, and note/target queries. The project manifest stays schema 1.
3. **Sources carry provenance fields.** A source stores title, type (`book`, `article`, `website`,
   `interview`, `archive`, `other`), author, publisher, URL text, published and accessed labels,
   locator, summary, certainty (`certain`, `likely`, `possible`, `speculative`, `disputed`), and a
   quality note. Certainty is the author's judgment, not a score.
4. **Notes carry a question, finding, intended use, certainty, and uncertainty.** Notes link to
   sources with an optional locator and excerpt, and to active project records of kind `document`,
   `scene`, `event`, or `entity`. Archived records remain visible as archived labels and cannot be
   newly linked.
5. **Commands are explicit and audited.** `list_research_notes`, `save_research_note`,
   `archive_research_note`, `list_research_sources`, `save_research_source`, and
   `archive_research_source` validate bounds, enums, cross-project ids, active targets, duplicate
   links, and archived records. Archive only; no hard delete. Audit events store ids only, never
   note or source bodies.
6. **UI stays in the existing editorial language.** **Research** uses **Notes** and **Sources**
   sections, search and filter controls, native dialogs with `Ctrl/Cmd+Enter` save and Escape close,
   clear empty/loading/error states, copy actions, and source/record jumps. The Project desk has
   eleven tabs; the existing native view picker and Go to entries include Research.

## Alternatives

- Add web search or URL fetching: rejected; it would add network access and consent obligations
  before ADR 0007 review and a retrieval security design.
- Store research notes as advisory notes: rejected; advisory notes are derived, cited model output
  with freshness rules, while research notes are author-entered project records.
- Add a separate research database or file store: rejected; SQLite already holds structured project
  records with migrations, backups, and archive support.
- Add a new top-level window or workspace: rejected; the Project desk already groups project
  knowledge and keeps one project per window.

## Consequences

- Schema 26 projects upgrade to schema 27 with a pre-migration backup. Existing rows and indexes
  are preserved.
- Generated contracts, the typed bridge, browser mock, and tests include the new DTOs and commands.
- Research notes and sources are local project data. They never change the manuscript or canon and
  are never sent to a model or external service.
- Phase 6.4 external providers remain gated under ADR 0007. Phase 6.8 completes the local-first
  Phase 6 slices.
