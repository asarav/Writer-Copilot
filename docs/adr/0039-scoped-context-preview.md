# ADR 0039: Scoped Deterministic Context Preview

- **Status:** accepted
- **Date:** 2026-12-16
- **Requirements:** PS-004, PS-005, PR-002, PR-004, PR-009, PR-010
- **Related:** ADR 0007, ADR 0035, ADR 0038, ADR 0005
- **Specification:** [Context preview](../components/context-preview.md)

## Context

ADR 0007 fixes the provider and consent boundary but enables no provider. Phase 6.1 added a
deterministic editorial brief, but an author still had no way to see which committed passages and
saved records a future editorial provider would receive. A scope preview is the consent foundation
for later intelligence slices. It must be deterministic, offline, read-only, and easy to test
without network or model code, and it must not require persisted state while no send exists.

## Decision

1. **One pure read model via one typed command.**
   `ProjectSession::get_context_package(input: ContextPackageInput) -> CoreResult<ContextPackage>`
   is exposed as the Tauri command `get_context_package`. There is no new table, migration, or
   manifest change (schema remains 22, manifest schema remains 1). The preview writes no files,
   no audit event, and no manuscript or canon changes. Like the editorial brief, it is
   rebuildable from current committed revisions and saved records and returns no session
   mutation.

2. **Scope is explicit and conservative by default.**
   - `documentIds` selects one or more active chapters. `selection` selects an inclusive
     zero-based top-level block range inside one active chapter. Setting both is rejected.
     Omitting both is rejected with a clear message; the UI supplies the active chapter or the
     first chapter with committed text.
   - Only committed current revisions are read through the normal verified revision reader.
     Unsaved recovery drafts, archived chapters, missing revisions, uncommitted chapters, and
     cross-project document ids are rejected or excluded with clear messages.
   - `frameId` selects one active narrative frame; omitted means the project's default frame.
     `timelineId` and `revealLimit` are optional; ids outside the project are rejected. Timeline
     and reveal filters apply to scenes, events, character states, knowledge boundaries, and
     meaning records. Facts and relationships are not narrative-time records and stay project
     scoped. Reader reveals are filtered to the selected document(s) and selection block range.
   - Include flags default to `false` in the DTO. The UI starts with style profile and brief
     metrics on, every record section off, and discloses those defaults.
   - The digest is SHA-256 over the canonical scope, section entries, exclusions, and warnings.
     Equal scope and data produce an equal digest; no timestamp or random value enters it.

3. **Output is ordered and shows provenance, size, exclusions, and warnings.**
   - Sections follow fixed order: manuscript, style profile, brief metrics, entities, facts,
     relationships, scenes, events, character states, knowledge boundaries, continuity, meaning
     records, editorial signals. Manuscript entries follow committed block order; records follow
     deterministic repository ordering.
   - Every entry carries source metadata: document id/title, revision id/number, block index or
     block range, character range where available, and record id/kind. Entry and section counts
     use Unicode scalar characters and a fixed disclosed estimate of 4 characters per token,
     rounded up per entry.
   - Exclusions are explicit rows with category, label, count, and reason. They cover
     unselected chapters, archived chapters, blocks outside a passage, unsaved recovery drafts
     (always disclosed), records not included by scope, rejected/superseded/stale records,
     records outside frame/timeline/reveal scope, decided signals, and empty optional sections.
   - A preview above 2,000 estimated tokens returns a warning; above 12,000 estimated tokens the
     read model returns a validation error with a clear message and never truncates. Both
     thresholds and the ratio are returned in the DTO.

4. **The preview lives in the existing Review section switcher.**
   **Context preview** is a fourth **Review** section after **Review queue**, **Editorial
   signals**, and **Canon overview**. It adds no Project tab and no modal chain. The section has
   native checkboxes, labelled selects for frame, timeline, and reveal limit, a privacy note
   ("No content leaves this device."), a budget card, a scope card with the full digest, native
   `<details>` disclosure lists for each included section with entry provenance, and an
   exclusions/warnings list. Loading, error, empty, warning, and oversized-error states are
   explicit. Selection-range requests are supported by the command, mock, and tests but are not
   exposed in this first UI.

5. **Browser-mock parity lives in its own module.**
   `apps/desktop/src/lib/mock/context-package.ts` mirrors validation, reading order, content
   templates, exclusion categories/reasons, budget thresholds/warnings, and a deterministic
   64-character digest. The mock router delegates `get_context_package` and passes existing mock
   project records. The Rust service is the source of truth for contracts.

## Alternatives rejected

- **Persist a context package or preview table.** Rejected because no transfer exists, the
  package is derived, and stored snapshots would add migrations and staleness rules without
  user value.
- **Send or call a provider from the preview.** Rejected by ADR 0007 and the slice boundary:
  no network, provider, or model call is added. Sending needs its own consent and provenance
  slice.
- **Truncate oversized scopes silently.** Rejected because a consent preview must show every
  included source. Oversized scopes fail with a clear message until the author narrows scope.
- **Build the package in the frontend from existing queries.** Rejected because ordering,
  redaction, budget, and digest rules need one testable source of truth and several round trips
  would risk disagreement with Review sections.
- **Add an eleventh Project tab or a modal wizard.** Rejected because the Review switcher
  already groups editorial surfaces and native fieldsets/disclosures keep the flow keyboard
  accessible without modal chaining.
- **Expose selection range in the first UI.** Rejected for now to keep the UI simple; the DTO,
  Rust service, mock, and tests support it for a later selection-scoped surface.

## Consequences

- No schema migration; schema remains 22 and the manifest/archive format is unchanged.
- New DTOs add eleven generated contract types (287 total). Tauri registration, typed API bridge
  and query key, and browser mock stay in sync.
- Rust tests cover deterministic read-only output and ordering, selection range validation,
  cross-project/archived/uncommitted errors, rejected and out-of-scope exclusions, reveal and
  timeline filtering, the 2,000-token warning, the 12,000-token oversized error, and unchanged
  audit counts. Mock, RTL, Playwright, and axe tests cover parity, scope changes, the large-scope
  warning, three desktop widths, and local-only copy.
- Phase 6.3 local model runtime remains opt-in and separately planned; this ADR enables no
  provider and no external transfer.
