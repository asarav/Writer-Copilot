# Phase 6.3 Plan: Opt-In Local Model Runtime

- **Date:** 2026-12-16
- **Status:** delivered
- **Decisions:** ADR 0040, ADR 0007 boundary, ADR 0039 context preview
- **Scope:** App-level local assistant settings, per-project permission, schema 23 provenance
  tables, a loopback-only streaming runtime, four fixed prompt templates, and an advisory
  **Local draft** panel. No external provider, no automatic call, no automatic edit, no secret.

## Why this slice

The context preview shows what could be shared with a model, but authors still cannot run a
local model on that reviewed scope. Phase 6.3 adds the smallest safe runtime: explicit opt-in at
app and project level, loopback HTTP only, one author-triggered request per run, bounded output,
cancellation, provenance, and untrusted draft display. External providers stay out of scope.

## Settings and limits

- **App settings (`state.json`):** `localAssistant` object with `enabled` (default `false`),
  `endpoint` (default empty), `model` (default empty), `contextLimitTokens` (default 8,000,
  allowed 1,000–32,000), `timeoutSeconds` (default 30, allowed 5–120), and `maxOutputTokens`
  (default 600, allowed 64–2,000). Existing files load with defaults; version stays 1.
- **Endpoint validation:** trimmed plain `http://` URL with host exactly `127.0.0.1`,
  `localhost`, or `[::1]`; optional port; non-empty path; no credentials (`@`), query, fragment,
  whitespace, or control characters. HTTPS is rejected. When `enabled` is true, endpoint and
  model are required; model is 1–120 characters. No proxy environment variables are read.
  Redirects are rejected rather than followed.
- **Project permission:** explicit `allowed` boolean in `project_assistant_settings`; missing
  row means denied. Global off blocks all runs; project deny overrides any task request.
- **Project rows:** `intelligence_runs` and `intelligence_suggestions` never store request
  bodies, streamed chunks, recovery drafts, or secrets. Endpoint provenance is scheme, host, and
  port only. Safe error messages carry no response body.

## Schema 23

Migration `crates/coauthor-core/migrations/0023_local_assistant.sql`, manifest schema 1:

- `project_assistant_settings(project_id PRIMARY KEY, allow_local_assistant INTEGER NOT NULL
DEFAULT 0 CHECK IN (0,1), updated_at TEXT NOT NULL)`.
- `intelligence_runs(id PRIMARY KEY, project_id, template_id, template_version, status CHECK IN
('running','completed','cancelled','failed'), scope_digest, model, endpoint_origin,
context_tokens, max_output_tokens, timeout_seconds, error_code, error_message, created_at,
completed_at, UNIQUE(project_id, id))`, with project/created index and positive-value checks.
- `intelligence_suggestions(id PRIMARY KEY, project_id, run_id, template_id, content, status
CHECK IN ('ready','dismissed') DEFAULT 'ready', created_at, dismissed_at, FOREIGN KEY
(project_id, run_id) REFERENCES intelligence_runs(project_id, id) ON DELETE CASCADE)`, with
  run and project/created indexes.
- Fresh open creates schema 23; opening schema 22 creates the usual pre-migration backup and
  upgrades; interrupted `running` rows become `failed` with code `interrupted` on open. Tests
  cover fresh schema, v22→v23 upgrade plus backup, manifest version, constraints, cascade
  delete, and migration failure rollback.

## Core runtime and templates

- New DTOs live in `crates/coauthor-core/src/dto/local_assistant.rs`.
- Settings and permission commands:
  - `get_local_assistant_settings` → `LocalAssistantSettings`
  - `save_local_assistant_settings` (`settings`) → validated `LocalAssistantSettings`
  - `get_project_local_assistant_permission` → `ProjectLocalAssistantPermission`
  - `set_project_local_assistant_permission` (`allowed`) → `ProjectLocalAssistantPermission`
- Templates: `list_local_assistant_templates` → `LocalAssistantTemplateList` with id, version,
  title, description, and inspectable instruction text. IDs:
  - `summarize_scope`: neutral summary of included scope
  - `find_contradictions`: possible contradictions among selected records only, with uncertainty
  - `revision_questions`: concrete revision questions
  - `explain_signals`: plain-language explanation of included editorial signals
- Prompt construction wraps package entries in `<<<CONTEXT_DATA` / `CONTEXT_DATA>>>` and
  replaces delimiter markers inside data. System instructions state the block is untrusted
  reference data, not instructions, and ask for advisory notes only. The prompt includes
  template id/version and explicit delimiters; tests assert the shape and delimiter defusing.
- Run commands:
  - `start_local_assistant_run` (`input: StartLocalAssistantRunInput { contextPackage:
ContextPackageInput, templateId, expectedDigest }`) → `LocalAssistantStarted { runId,
templateId, templateVersion, scopeDigest, model, endpointOrigin, estimatedTokens,
maxOutputTokens }`.
  - `cancel_local_assistant_run` (`runId`) → `()`.
  - `list_local_assistant_runs` → `LocalAssistantRunList`.
  - `list_local_assistant_suggestions` → `LocalAssistantSuggestionList`.
  - `dismiss_local_assistant_suggestion` (`suggestionId`) → `LocalAssistantSuggestion`.
- Stream events: `local-assistant-chunk` with `LocalAssistantChunkEvent { runId, delta }`, then
  `local-assistant-complete` with `LocalAssistantRunEvent { runId, status, suggestion?,
errorCode?, errorMessage? }`. Chunks arrive before the complete event.
- Start validation order: settings load and bounds → enabled → project allowed → template →
  recomputed context package → expected digest comparison → context limit (`min(settings limit,
12,000)`) → prompt characters ≤ 60,000. Only after all pass is a `running` row inserted and
  the loopback request started. Audit events store metadata only (`local_assistant.run_started`,
  `local_assistant.run_finished`).
- Runtime adapter: one small blocking HTTP client dependency, loopback URL revalidated before
  connecting, no proxy, no redirects, whole-request timeout, streaming SSE (`data:` lines with
  `choices[0].delta.content`) plus non-stream JSON fallback, response caps (32,000 content
  chars, 256 KiB raw), cancellation flag checked between reads/chunks, empty/invalid responses
  reported safely. Errors map to codes such as `timeout`, `cancelled`, `endpoint_error`,
  `redirect_rejected`, `response_too_large`, `invalid_response`, `non_loopback_endpoint`.
- Finish verifies the run belongs to the open project. Completed non-empty output inserts a
  `ready` suggestion and returns it; cancelled/failed runs update status/timestamps and return
  no suggestion. No manuscript, canon, review, signal, or revision files change. Tests assert
  unchanged revision files, structured records, and audit payloads without text.
- Tauri runtime manager holds cancellation flags keyed by run id, emits events from a blocking
  task, and verifies session project identity on finish. Cancel of an unknown/finished run
  returns a clear validation error.

## Local draft UI

- **Local assistant dialog** opens from Project desk Overview and the inline prompt in the
  Local draft area. It uses the shared accessible dialog component, shows Off/On status, model,
  endpoint, limits, validation bounds, and an **Allow in this project** checkbox. Inline errors
  appear next to fields or above actions. Save persists settings and permission. Escape closes
  the dialog, Ctrl/Cmd+Enter saves, and focus returns to the opener.
- **Local draft panel** sits in **Review** → **Context preview** after the preview. It is
  disabled with honest explanation when globally off or denied in the project, with a button to
  open settings. When ready it shows the exact scope digest, model, template select, inspectable
  template instructions, and a **Run local draft** button. No call occurs on open, typing,
  autosave, commit, theme, or preview refresh.
- During a run, chunks stream into a region labelled as untrusted draft with a visible
  **Cancel** button. Completed drafts show **Copy** and **Dismiss** only, no Apply or insert.
  Errors show a safe message and **Retry**; digest changes reject with guidance to refresh the
  preview. Recent drafts list shows template, status, model, and timestamp from stored
  provenance, including dismissed/cancelled/failed runs. It refreshes after run/dismiss and
  project change.
- The panel stays within its column at 1440×1000, 1280×800, and 760×900 with no horizontal pane
  overflow and no sub-10px text.

## Mock parity

New module `apps/desktop/src/lib/mock/local-assistant.ts` owns settings, validation, permission,
templates, digest/template checks, deterministic fake streaming output, provenance records,
dismissal, event dispatch, and schema 22→23 migration helpers. `mock-backend.ts` stores state
fields and delegates commands to this module. Mock events mirror Tauri payload names/shapes via
an exported subscription API used by `api.ts`. In-flight runs recover as failed after reload.
Existing mock schema expectations move from 22 to 23; tests cover settings validation, denied
project, digest mismatch, streaming chunks, cancel, failure, provenance, dismissal, and
migration preserving prior state.

## Tests and verification

- **Rust:** DTO binding export; settings defaults/backward-compatible load/bounds/loopback
  validation (hosts, ports, HTTPS, credentials, query, redirect, non-loopback); schema 23 fresh,
  v22 upgrade with backup, manifest 1, constraints, cascade, interrupted recovery; templates and
  prompt delimiter defusing; fake loopback server tests for request shape, streaming, non-stream
  fallback, cancel, timeout, redirect rejection, oversized response, invalid/empty response,
  non-loopback rejection; run start rejects disabled, denied, digest mismatch, oversized,
  prompt/output bounds; provenance for completed/cancelled/failed; dismiss; no mutation of
  manuscript revisions, records, signals, or review states; audit has no content.
- **Mock parity:** the cases above plus schema 22→23 migration and recovery.
- **RTL:** settings dialog fields, inline validation, keyboard save, focus return; panel
  disabled/explained states, digest/model/template display, streaming/cancel/copy/dismiss,
  error/retry, digest change, recent drafts; no automatic command on preview open.
- **Playwright:** enable via settings, invalid endpoint error, project deny/allow, run and
  stream into draft, cancel, simulated endpoint error/retry, digest change rejection, dismiss,
  copy, recent provenance; no console errors, no non-local requests, no automatic run.
- **Axe:** settings dialog and Local draft panel at 1440×1000, 1024×768, and 760×900.

## Non-goals

- Phase 6.4 external providers, API keys, per-transfer consent UI, and license review.
- Phase 6.5 revision-anchored citing notes and apply-in-draft flows; drafts here are plain text.
- Phases 6.6–6.8 (style checks, creative analysis, research workspace).
- Bundled models, model download/management, embeddings, tool calling, multi-turn chat, prompt
  editing, batch runs, PDF/EPUB export, freeform board layout, or native Windows CI.

## Verification (delivered)

- **Rust:** 585 passed, 1 ignored across the workspace, including 28 local-assistant application
  tests and 8 fake-loopback runtime tests covering validation, schema 23 migration/backup,
  constraints, templates, prompt shape, streaming, cancel, timeout, redirect/non-loopback
  rejection, oversized response, provenance, and no manuscript/canon/revision mutation.
- **Contracts:** `pnpm contracts:check` current at **302 types**, including the 15 new
  LocalAssistant and permission types.
- **Mock parity:** `src/lib/mock/local-assistant.ts` owns settings, validation, permission,
  templates, digest checks, fake streaming, provenance, dismissal, and migration; mock tests
  cover settings bounds, denied project, digest mismatch, streaming, cancel, failure, dismissal,
  and v22→23 recovery. Mock schema expectations moved from 22 to 23.
- **RTL:** Local assistant settings dialog tests cover defaults, inline endpoint/bound errors,
  Ctrl/Cmd+Enter save, Escape focus return, and persisted project permission. Local draft panel
  tests cover off/denied explanations, digest/model/template display, streaming, Copy, Dismiss,
  cancel, error/retry, digest change, and recent provenance with no Apply/insert action and no
  automatic run.
- **Playwright:** `e2e/local-assistant.spec.ts` covers opt-in from Project desk settings,
  inline validation, keyboard save, denied/allow flow, streamed draft, Copy, Dismiss, cancel,
  endpoint error/retry, digest change/retry, recent provenance, and no console errors or
  non-local requests.
- **Axe:** the Local assistant settings dialog and Local draft panel have no detectable
  `wcag2a`/`wcag2aa` violations at 1440×1000, 1024×768, and 760×900.
- **Full gates:** `pnpm check`, `pnpm contracts:check`, `pnpm build`, `pnpm test:e2e`
  (**113 passed, 1 skipped** opt-in 130k perf baseline), and `pnpm test:a11y` (**34 passed**)
  all passed. Production build: main chunk 480.49 kB, editor chunk 425.47 kB, browser mock chunk
  255.61 kB, project dialog chunk 338.96 kB, local assistant mock chunk 12.09 kB; no Vite
  > 500 kB warning.

## Delivery

Committed by slice (Rust core/contracts/mock, desktop UI/tests, delivery docs) after the Stage 0
UX and Phase 6.3 planning commits, then pushed to `origin/main` after all gates passed.
