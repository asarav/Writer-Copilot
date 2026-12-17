# Phase 6 Rest Plan: Optional Editorial Intelligence Beyond the Deterministic Brief

- **Date:** 2026-12-17
- **Status:** 6.1–6.3 and 6.5–6.8 delivered; 6.4 planned
- **Boundary:** ADR 0007 (provider and consent boundary), ADR 0035 (signals), ADR 0038 (brief)
- **Goal:** add optional, citation-backed editorial assistance on top of the deterministic
  workspace without changing the offline core or editing author content silently.

This plan records the remaining Phase 6 work in detail so follow-up slices can start from a
concrete dependency order. Each slice needs its own ADR/plan update before schema or UI work.
No provider is enabled today; Phase 6.1's brief is deterministic and read-only.

## Dependency order

| Slice | Outcome                                                       | Prerequisites                | Schema    | Provider needed |
| ----- | ------------------------------------------------------------- | ---------------------------- | --------- | --------------- |
| 6.1   | Deterministic editorial brief (delivered)                     | ADR 0038                     | none      | no              |
| 6.2   | Scoped context package read model and preview (delivered)     | ADR 0007, ADR 0038, ADR 0039 | none      | no              |
| 6.3   | Local model runtime and provider registry, opt-in             | ADR 0007, 6.2                | likely 23 | local only      |
| 6.4   | External provider adapters with per-transfer consent          | 6.3, license review          | maybe 23  | optional        |
| 6.5   | Revision-aware advisory notes with citations (delivered)      | 6.2–6.3                      | 24        | local only      |
| 6.6   | Contextual prose/style checks and cliché guidance (delivered) | 6.5, style profile           | 25        | local first     |
| 6.7   | Context-grounded creative analysis (delivered)                | 6.5                          | 26        | local first     |
| 6.8   | Optional research workspace with provenance (delivered)       | 6.1, consent boundary        | 27        | no              |

## 6.2 Context package read model and preview (no provider) — delivered

Delivered in [`phase-6.2-plan.md`](phase-6.2-plan.md) with ADR 0039 and no schema change. The
read-only `get_context_package` returns deterministic ordered sections with provenance,
exclusions, token estimates, warnings, and a scope digest; **Context preview** is the fourth
**Review** section with a "No content leaves this device." note. No provider, model, network
call, file write, or automatic edit exists.

**Purpose:** let the author see exactly what would be sent to a model before any provider is
enabled, and make scope rules testable without network code.

- **Read model:** `get_context_package` (or preview command) accepts explicit scope: project
  id, document id(s) or selection range, revision policy (committed only), narrative frame and
  timeline, spoiler/reveal limit, include/exclude flags for style profile, entities, facts,
  relationships, scenes, events, character states, knowledge boundaries, continuity, meaning
  records, signals, and brief metrics. Defaults are conservative and disclosed.
- **Output:** ordered sections with source/provenance metadata (document/revision/block/range
  or record id/kind), character or token estimate, exclusions and reasons, and a digest of the
  scope. No file is written; no audit event unless a send is attempted later.
- **Controls:** reject cross-project ids, missing/stale revisions, archived records, and
  oversized scopes with clear messages; never include recovery drafts; exclude secrets and
  unrelated projects.
- **UI:** Preview panel in Project desk (probably under Review or a new schema-free surface)
  showing scope, included sources, excluded sources, estimated budget, and "No content leaves
  this device." Use native disclosure/expandable lists, keyboard accessible, no modal chain.
- **Tests:** Rust scope/privacy/ordering tests; mock parity; RTL for preview and exclusions;
  Playwright for scope changes and large-scope warning; axe at three desktop sizes.
- **Exit criteria:** preview is fully deterministic, has no provider call, and shows every
  source it would send.

## 6.3 Local model runtime and provider registry (opt-in) — delivered

Delivered plan and decisions are in [`phase-6.3-plan.md`](phase-6.3-plan.md) and
ADR 0040: opt-in app settings and per-project permission, schema 23 provenance, a
loopback-only streaming runtime, four versioned templates, a **Local assistant** settings
dialog, and an untrusted **Local draft** panel with Copy and Dismiss only. External providers
remain 6.4.

**Purpose:** support a user-configured local model without bundling weights or making a network
call by default.

- **Settings:** provider registry stores capability classes and local endpoint/binary settings
  in app settings, not in project records. No API keys in project folders or archives. Local
  runtime status, model name, context limit, and capabilities are shown to the author.
- **Runtime adapter:** request/response cancellation, timeouts, token limits, streaming text to
  a draft panel, failure handling, and explicit opt-in. No model call on open, typing, autosave,
  commit, scan, or brief read. Model calls are author-initiated only.
- **Provenance:** schema 23 (indicative) `intelligence_runs` and `intelligence_suggestions`
  storing provider/model/template version, scope digest, timestamps, status, cited anchors
  (document, revision, block, range, excerpt hash/record ids), and author decision
  (open/intentional/dismissed/applied in draft). Derived tables are rebuildable; no manuscript
  or canon writes.
- **Prompts/templates:** versioned local templates for "summarize selection", "find
  contradictions in selected records", "suggest revision questions", and "explain a signal".
  Prompt text is inspectable; user content is delimited as data, not instructions.
- **Tests:** fake local adapter contract tests, cancellation/timeout, no-network assertion,
  provenance round-trip, schema 23 migration + backup, and no-automatic-edit tests.

## 6.4 External provider adapters with per-transfer consent

**Purpose:** optional replaceable providers after local support and license review.

- Implement capability adapters only behind the ADR 0007 consent gate. Before each send, show
  provider, purpose, model, exact scope from 6.2, and a summary of content categories. Deny by
  default; project-level deny overrides task requests; revoke and audit locally.
- API keys use OS credential storage or environment configuration, never SQLite project rows,
  logs, exports, or archives. Request bodies and responses are not logged by default.
- External output is untrusted draft text, validated for citations against the referenced
  revision/record, marked stale when sources change, and never auto-applied.
- Tests: no network without consent, scope preview matches request, deny/revoke behaviour, key
  redaction, provider swap through the same interface, and archive/export exclusion of secrets.
- Trigger: only after 6.3 is stable, a human license/privacy review is recorded, and provider
  setup UX is designed. No vendor is chosen by this plan.

## 6.5 Revision-aware advisory notes with citations — delivered

Delivered in [`phase-6.5-plan.md`](phase-6.5-plan.md) with ADR 0041 and schema 24. Templates
v2 request cited `NOTE / OBSERVATION / SUGGESTION / SOURCES` output; **Review → Advisory notes**
shows source cards, fail-closed staleness, Copy/Dismiss/Intentional/Reopen decisions, and no
automatic edits. **Local draft** links to extracted notes and explains when citations are absent.

**Purpose:** turn model output into useful editorial notes without lowering author control.

- Suggestions are anchored to committed revision and block/range or record ids, carry excerpt
  hashes, and show source passages. Applying a note opens the normal editor/draft flow; no
  automatic manuscript or canon mutation. Dismiss/intentional decisions survive rescans like
  signals; stale anchors stay visible and disabled.
- Surface: reuse Review sections or a dedicated **Notes** section inside Review, not an extra
  Project tab unless explicitly decided. Suggested copy must separate observation from opinion
  and avoid universal quality scores.
- Batch actions only after individual review works; follow ADR 0036 patterns (per-item
  outcomes, skip reasons, normal plus batch audit).

## 6.6 Contextual prose/style checks and cliché guidance — delivered

Delivered in [`phase-6.6-plan.md`](phase-6.6-plan.md) with ADR 0042 and schema 25. Ruleset
version 2 adds deterministic `cliche_phrase` and `repeated_phrase` signals in **Review →
Editorial signals**. Template version 3 adds `check_prose_style` ("Check prose and style") for
possible clichés, voice/POV/tense/distance drift, and repeated phrasing using the selected scope
and style profile; cited output becomes **Review → Advisory notes**. No trope is labelled a
defect automatically, no score is produced, and no automatic edit or external provider exists.

## 6.7 Context-grounded creative analysis — delivered

Delivered in [`phase-6.7-plan.md`](phase-6.7-plan.md) with ADR 0043 and schema 26. Two local
templates join version 4: `explore_creative_angles` ("Explore creative angles") and
`suggest_story_directions` ("Suggest story directions"). They run only on author-selected scope,
compare only within that scope, and report `DIMENSION`, `ALTERNATIVES`, and `UNCERTAINTY` with
citations in **Review → Advisory notes**. No universal creativity score, ranking, originality
verdict, trope defect label, external originality database or upload, or automatic manuscript or
canon edit exists. Phase 6.4 remains gated under ADR 0007.

## 6.8 Optional research workspace — delivered

Delivered in [`phase-6.8-plan.md`](phase-6.8-plan.md) with ADR 0044 and schema 27: offline,
author-entered research notes and sources with provenance, source links, and active project
record links in the eleventh **Research** Project tab (**Notes** and **Sources** sections). URLs
are stored as citation text only. No web retrieval, URL fetch, external provider, telemetry,
automatic manuscript/canon edit, or automatic external navigation exists. External research
providers remain out of scope until ADR 0007 consent, license review, and a retrieval security
design exist.

## Cross-cutting requirements

- **Offline core:** no model dependency for editing, saving, importing, exporting, searching,
  scanning, continuity, canon review, or the brief.
- **Privacy:** explicit scope and consent; no telemetry; secrets outside projects; archives
  exclude provider secrets.
- **Author control:** nothing rewrites manuscript or canon automatically; all output is
  advisory, cited, and reversible.
- **Honesty:** deterministic metrics and model observations are visibly distinguished; no
  objective quality score; "No AI runs by default" copy remains true.
- **Performance:** context preview and provider calls must not block the editor; measure 130k
  manuscript scope and long selections before default budgets.
- **Documentation:** each slice updates ADR/plan/component docs, traceability, deferred work,
  README/AGENTS/handoff, CHANGELOG, and WORKLOG.

## Immediate next slice recommendation

Phases 6.3 and 6.5–6.8 are delivered. Keep Phase 6.4 gated on a recorded human license/privacy
review, provider setup UX, and a separate plan under ADR 0007. Next: a Publication Studio
export slice (PDF/EPUB with explicit layout/font/preflight constraints), paired with workflow and
navigation polish.
