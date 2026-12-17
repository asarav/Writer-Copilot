# Local Assistant

The local assistant is an opt-in, author-triggered local model runtime (Phase 6.3, ADR 0040).
It uses the reviewed context package from **Review** → **Context preview**, sends one
loopback-only HTTP request, and streams untrusted advisory draft text into a panel with Copy and
Dismiss only. It never edits the manuscript, canon, review states, or revision files, and it
makes no external request.

![Local draft panel with template choice, untrusted cited draft, saved-note handoff, and recent drafts](../screenshots/local-assistant.png)

## Settings and permissions

- **Global settings** live in app `state.json` under `localAssistant`: `enabled` (default
  false), `endpoint` and `model` (default empty), `contextLimitTokens` (default 8,000,
  1,000–32,000), `timeoutSeconds` (default 60, 5–120), and `maxOutputTokens` (default 1,200,
  64–2,000). Missing fields load as defaults. Settings are not stored in project folders or
  archives.
- **Endpoint** must be plain `http://` to exactly `127.0.0.1`, `localhost`, or `[::1]`, with an
  optional port and a path. HTTPS, credentials, queries, fragments, whitespace, non-loopback
  hosts, proxy environment variables, and redirects are rejected.
- **Project permission** is an explicit allow flag in schema 23; an absent row means denied.
  Both global enable and project allow are required. A project deny overrides requests.

## Commands, events, and contracts

- Rust DTOs: `crates/coauthor-core/src/dto/local_assistant.rs`; runtime and persistence:
  `crates/coauthor-core/src/application/local_assistant.rs`,
  `crates/coauthor-core/src/domain/local_assistant.rs`, and
  `crates/coauthor-core/src/infrastructure/local_runtime.rs`.
- Commands: `get_local_assistant_settings`, `save_local_assistant_settings`,
  `get_project_local_assistant_permission`, `set_project_local_assistant_permission`,
  `list_local_assistant_templates`, `start_local_assistant_run`, `cancel_local_assistant_run`,
  `list_local_assistant_runs`, `list_local_assistant_suggestions`, and
  `dismiss_local_assistant_suggestion`.
- Events: `local-assistant-chunk` (`{ runId, delta }`) then `local-assistant-complete`
  (`{ runId, status, suggestion?, errorCode?, errorMessage? }`).
- `StartLocalAssistantRunInput` carries the same `ContextPackageInput`, a template id, and the
  expected scope digest. The backend recomputes the package and rejects disabled/denied scopes,
  digest changes, oversized scopes, prompt limits, and budget overruns before connecting.
- Browser parity lives in `apps/desktop/src/lib/mock/local-assistant.ts`; the router delegates
  to it and schema 22→23 migration preserves existing mock data.

## Templates and prompt boundary

Seven version 4 templates are listed by `list_local_assistant_templates` with title, description,
and inspectable instruction text: `summarize_scope`, `find_contradictions`,
`revision_questions`, `explain_signals`, `check_prose_style` (Phase 6.6),
`explore_creative_angles`, and `suggest_story_directions` (Phase 6.7). The selected template
description is shown below the picker. Manuscript and record content is wrapped in an explicit
`<<<CONTEXT_DATA` / `CONTEXT_DATA>>>` block; delimiter markers inside data are defused. System
instructions state that the block is untrusted reference data, never instructions, and that
output is advisory only. A closing reminder after the data block asks for 1–6 notes and a
`SOURCES:` line that cites at least one data label on every note.

## Runtime bounds and provenance

- Request: OpenAI-compatible chat completions JSON with `stream: true`, model, system/user
  messages, `max_tokens`, and `reasoning_effort: "none"` so reasoning models answer directly
  instead of spending the output budget on hidden thinking. Responses may be SSE `data:` chunks
  (`choices[0].delta.content`) or a non-stream JSON body (`choices[0].message.content`).
- Limits: 60,000 prompt characters, 32,000 response characters, 256 KiB raw response, timeout
  setting, output token cap, and cancel checked between stream chunks. No proxy or redirect
  following. Errors use short safe messages and omit body content. A response with only hidden
  reasoning or an exhausted output limit before any text returns a clear error instead of blaming
  the model name. Models that ignore `reasoning_effort` may need thinking turned off in their own
  settings; verbose models may need a higher Maximum output value.
- Schema 23 tables: `project_assistant_settings`, `intelligence_runs`, and
  `intelligence_suggestions`. Runs store metadata, scope digest, template id/version, model,
  endpoint origin (scheme/host/port), budgets, status, error code/message, and timestamps.
  Suggestions store completed draft text and `ready`/`dismissed` status. Request bodies, stream
  chunks, recovery drafts, and secrets are not stored. Runs are recorded even when cancelled or
  failed; interrupted `running` rows become failed on open. Project-owned suggestions cascade
  from their run.
- Audit events `local_assistant.run_started` and `local_assistant.run_finished` contain only
  ids, template, status, and safe error code, never manuscript content.

## UI

- **Local assistant** dialog in Project desk Overview and the inline prompt in **Context
  preview**: Off/On status, endpoint, model, limits, **Allow in this project**, inline validation
  errors, Escape close, Ctrl/Cmd+Enter save, focus return.
- **Local draft** panel in **Review** → **Context preview** after the preview: disabled and
  explained when off or denied; when ready shows exact digest, model, template select, template
  instructions, and **Run local draft**. Streaming shows Cancel; completed output shows Copy
  and Dismiss only. Errors show Retry; digest changes show refresh guidance; recent drafts show
  stored provenance. No command runs automatically on open, typing, autosave, commit, or page
  load.

## Advisory notes extraction (Phase 6.5)

All seven version 4 templates ask for 1–6 cited notes
(`NOTE / OBSERVATION / SUGGESTION / SOURCES [C#]`). On completion the pure parser stores only
notes with at least one valid manuscript or active-record
anchor in schema 24, in the suggestion transaction. The raw **Local draft** panel shows the saved
cited note count and **View advisory notes**, or explains that no cited notes were extracted while
keeping Copy/Dismiss. The citation catalog is in-memory only and never persisted. No new provider
or network path is added. See [advisory-notes.md](advisory-notes.md) and
[ADR 0041](../adr/0041-revision-aware-advisory-notes.md).

## Acceptance criteria

A model call cannot happen unless global settings are enabled, the project allows it, the
author starts it with a current digest, and the endpoint is loopback plain HTTP. Cancel, timeout,
budget, and response limits stop or reject safely. Output remains an untrusted draft and never
changes manuscript, canon, review states, signals, or revision files.
