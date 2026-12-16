# Phase 6.2 Plan: Scoped Deterministic Context Preview

- **Date:** 2026-12-16
- **Status:** delivered
- **Decisions:** ADR 0039, ADR 0007 boundary, ADR 0038 read-model pattern
- **Scope:** Read-only, offline preview of the committed passages and saved records a future
  editorial provider could receive. No schema change, no provider calls, no manuscript writes.

## Why this slice

ADR 0007 fixes the provider and consent boundary and enables no provider. Phase 6.1's
deterministic brief answers what state the manuscript is in; authors still could not see which
exact committed text and records a future provider would receive, or how large the scope would
be. A deterministic preview is the consent and scope foundation for later intelligence slices
and can be tested without network or model code.

## Delivered scope

1. **Read model — `get_context_package`**
   - `ContextPackageInput` selects active chapters or one inclusive block range, optional frame,
     timeline, and reveal limit, and include flags for style profile, brief metrics, entities,
     facts, relationships, scenes, events, character states, knowledge boundaries, continuity,
     meaning records, and signals. All include flags default to `false`.
   - Validation rejects cross-project ids, missing/archived chapters, chapters with no committed
     revision, invalid ranges, combined chapter ids and selection, unknown frame/timeline ids,
     and scopes above the fixed 12,000-token limit with clear messages. Recovery drafts are never
     included.
   - Output has fixed section order (manuscript through editorial signals), per-entry source
     provenance, character/token estimates at a fixed 4 characters per token, exclusions with
     labels/counts/reasons, a 2,000-token warning, budget fields, and a deterministic SHA-256
     scope digest over canonical scope/entries/exclusions/warnings.
   - No schema change (schema remains 22, manifest remains 1), no audit write, no file write, no
     model or network call, and no manuscript or canon change.

2. **Review surface — `ContextPreviewSection`**
   - **Context preview** is the fourth **Review** section after **Review queue**, **Editorial
     signals**, and **Canon overview**. No new Project tab and no modal chain.
   - Shows "No content leaves this device.", chapter checkboxes (default active or first
     committed chapter), labelled **Narrative frame**, **Timeline**, and **Reveal limit**
     selects, include checkboxes (style profile and brief metrics on by default; records off),
     a budget card, a scope card with the full digest, native `<details>` lists of included
     sections with provenance, and exclusions/warnings.
   - Loading, error with retry, empty-project, warning, and oversized-error states are explicit.
     Selection-range support exists in the command, mock, and tests but is not exposed in UI. At
     narrow desktop widths the Review section switcher wraps so the Project desk content pane
     never scrolls horizontally.

3. **Contract and mock parity**
   - Eleven DTOs add generated contract types (287 total). The Tauri command is registered in
     `apps/desktop/src-tauri/src/lib.rs`; the typed API bridge and project-scoped query key are
     in `apps/desktop/src/lib/api.ts`.
   - `apps/desktop/src/lib/mock/context-package.ts` mirrors validation, ordering, content and
     exclusion templates, budget thresholds, warnings, and a deterministic 64-character digest;
     the mock router delegates `get_context_package`.

4. **Docs and planning**
   - Added ADR 0039, this plan, and [context-preview.md](../components/context-preview.md);
     updated ADR index, context-assembly status, phase 6 rest plan, roadmap, product assessment,
     traceability, deferred work, data model, handoff, AGENTS, README, CHANGELOG, and WORKLOG.
   - No new dependency, provider code, secret, or external request.

## Tests and verification

- Rust: deterministic read-only output and ordering, selection validation and scope errors,
  rejected/out-of-scope exclusions, reveal/timeline filters, 2,500-token warning, 12,500-token
  oversized error, and unchanged audit counts.
- Mock parity: determinism/read-only/contract, passage/invalid/off-flag exclusions, and
  warning/oversized scope.
- RTL: privacy/scope/toggles/exclusions, chapter scope and empty prompt, warning and oversized
  error.
- Playwright: scope/privacy/no external requests/no console errors; large-scope warning after a
  large committed chapter; no narrow-width pane overflow.
- Axe: Context preview at 1440×1000, 1024×768, and 760×900.
- Browser audit at 1440×1000 and 760×900: no overflow, no external requests, no console/page
  errors, minimum visible text 11.2 px, keyboard focus through controls. A post-delivery re-audit
  covered the refactored default selection, every scope control and provenance disclosure,
  chapter switching, and warning/oversized states; it fixed the Review section switcher
  overflowing the 760 px pane by letting its buttons wrap and added Playwright regression
  coverage.
- Full gates, counts, and build sizes are recorded in `WORKLOG.md` and
  `requirements-traceability.md`.

## Non-goals and next triggers

- No model/provider runtime, network call, send flow, streaming, prompt UI, embeddings, or
  generative suggestions. See [`phase-6-rest-plan.md`](phase-6-rest-plan.md) and ADR 0007.
- No selection-range UI yet; the contract and tests are ready for a later slice.
- No persisted preview or truncation; revisit only under a later approved plan.
- No PDF/EPUB, freeform board layout, or native Windows smoke/performance CI; those remain in
  [`deferred-work.md`](deferred-work.md) with their triggers.
