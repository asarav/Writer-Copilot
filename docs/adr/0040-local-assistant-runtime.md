# ADR 0040: Opt-In Local Model Runtime

- **Status:** accepted
- **Date:** 2026-12-16
- **Requirements:** PR-002, PR-003, PR-004, PR-005, PR-008, PR-009, PR-010, PR-011
- **Related:** ADR 0007, ADR 0004, ADR 0005, ADR 0039
- **Specification:** [Local assistant](../components/local-assistant.md), [Context preview](../components/context-preview.md)

## Context

ADR 0007 fixes the provider and consent boundary but enables no provider. Phase 6.2 delivered a
read-only context preview that shows the exact committed passages and saved records a model
could receive. Authors can now ask for an optional local model that uses that reviewed scope
without adding external providers, telemetry, bundled weights, secrets, or automatic edits.
Local runtimes vary in endpoint shape, speed, and failure modes, so the boundary must remain
narrow and testable without a real model.

## Decision

1. **Local only and off by default.** The runtime accepts a plain HTTP endpoint whose host is
   exactly `127.0.0.1`, `localhost`, or `[::1]`. It rejects HTTPS, credentials in the URL,
   queries, fragments, redirects, and non-loopback hosts. The HTTP client ignores proxy
   environment variables. No bundled model, download, cloud provider, telemetry, or external
   request is added. External providers remain Phase 6.4.

2. **Two explicit opt-ins.** App-level settings in `state.json` hold the enabled flag, endpoint,
   model name, context limit, timeout, and output token cap. The defaults are off, empty
   endpoint and model, 8,000 context tokens, 30 seconds, and 600 output tokens. Existing
   `state.json` files load with those defaults. Each project also needs explicit permission in
   schema 23; absent rows mean denied. A project deny overrides settings and task requests.

3. **Author-initiated runs only.** No run starts on open, load, typing, autosave, commit, scan,
   brief read, or preview refresh. The author chooses a versioned template, reviews the exact
   context package and scope digest, and clicks the run button. The backend recomputes the
   package, rejects disabled settings, denied projects, digest mismatches, oversized scopes,
   prompt limits, and budget overruns, and only then opens the loopback connection.

4. **Delimited data and fixed templates.** Four versioned templates ship locally:
   `summarize_scope`, `find_contradictions`, `revision_questions`, and `explain_signals`.
   Template text is inspectable through a read-only list command. Manuscript and record text is
   wrapped in an explicit data block and delimiter occurrences in the data are defused. System
   instructions state that the data is untrusted reference material, never instructions.
   Responses are streamed as untrusted advisory draft text.

5. **Bounded runtime.** A run uses a single streaming request with a whole-request timeout, a
   maximum output token setting, maximum prompt characters (60,000), maximum response characters
   (32,000), and a raw response byte cap (256 KiB). Cancellation is checked between stream
   chunks and stops storing output once requested. Failures use short safe messages and never
   include request or response bodies. No proxy configuration is read, and redirects fail
   closed.

6. **Schema 23 stores provenance and drafts only.** `project_assistant_settings` stores the
   per-project allow flag. `intelligence_runs` stores run id, project id, template id/version,
   status (`running`, `completed`, `cancelled`, `failed`), scope digest, model, endpoint origin
   (scheme, host, port only), token budget fields, safe error code/message, and timestamps.
   `intelligence_suggestions` stores completed advisory draft text, status (`ready`,
   `dismissed`), and timestamps, owned by project and run with cascading delete. Runs record
   provenance even when cancelled or failed. Request bodies, response streams, recovery drafts,
   and secrets are never stored in project rows, archives, audit payloads, or logs. Manifest
   schema remains 1.

7. **Advisory drafts, no mutation.** A run never edits manuscript files, revisions, canon,
   review states, signals, or structured records. The **Local draft** panel offers Copy and
   Dismiss only. There is no Apply/insert action. Interrupted runs are marked failed on reopen.

## Alternatives rejected

- **Enable a bundled or default local endpoint.** Rejected because it changes offline behavior
  and privacy expectations without an explicit author choice.
- **Allow arbitrary URLs behind a "local" label.** Rejected because a typo or configuration
  could send manuscript text off the machine and would make consent depend on naming honesty.
- **Store prompts, full responses, or settings in project records/archives.** Rejected because
  project portability must not depend on a model or carry machine-specific endpoints or secrets.
- **Treat model output as trusted instructions or apply it.** Rejected by PR-002 and ADR 0007:
  output is untrusted draft text, and edits stay explicit author actions through the editor.
- **Reuse the external-provider consent gate now.** Rejected because no external transfer is in
  scope; Phase 6.4 must design per-transfer consent and credential storage separately.

## Consequences

- Schema advances 22→23 with a pre-migration backup, fresh-schema, upgrade, and constraint
  tests; manifest and `.coauthorarchive` format stay version 1.
- New commands cover settings, project permission, template listing, start/cancel with stream
  events, run/suggestion listing, and suggestion dismissal. Browser mock parity lives in a
  dedicated module and mirrors schema 22→23 migration.
- One small blocking HTTP client dependency is added and restricted to validated loopback
  endpoints. Fake loopback server tests cover request shape, streaming, cancel, timeout,
  redirect rejection, oversized response, and non-loopback rejection.
- UI adds the **Local assistant** settings dialog and the **Local draft** panel in **Review** →
  **Context preview** with exact digest, model, template, limitations, recent provenance, and
  no automatic calls.
- PR-008 remains partially implemented: the local runtime capability boundary exists, but
  external replaceable providers, cited review notes (6.5), and later intelligence slices remain
  planned in [`phase-6-rest-plan.md`](../planning/phase-6-rest-plan.md).
