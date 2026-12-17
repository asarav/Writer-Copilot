# ADR 0035: Deterministic editorial signals and provider boundary

- **Status:** accepted
- **Date:** 2026-12-16
- **Requirements:** NI-008, PR-008, prose/style editorial feedback
- **Related:** ADR 0004, ADR 0024, ADR 0033

## Context

Coauthor is deterministic and offline today. The product name and roadmap imply model
assistance, but ADR 0007 (model/provider capability abstraction) is still open. The product
needs useful editorial feedback now without hidden network calls, quality scores, or automatic
manuscript edits.

## Decision

- **Deterministic signals only.** Scan active committed revisions for long paragraphs, long
  sentences, repeated sentence openings, possible filler phrases, and chapter metrics (average
  sentence length and dialogue share). Thresholds are fixed and versioned (ruleset version 1).
  No score claims literary quality.
- **Author control.** Signals cite document, revision, block, character range, and excerpt.
  Authors can mark a signal **Intentional** or **Dismissed**. Rescans keep terminal decisions and
  mark changed anchors stale. Scans and decisions never change manuscript text.
- **Schema 22.** Add `editorial_signals` with project, anchor, rule, detail, excerpt, status
  (`open`, `intentional`, `dismissed`), and timestamps. Migration has a pre-migration backup,
  v21→v22 upgrade tests, constraints, and indexes. Manifest schema stays 1.
- **Surface.** Put **Editorial signals** inside the existing **Review** tab so the Project desk
  keeps the existing tabs unchanged. Sources open through the existing source-jump path and return to the section.
- **Provider boundary.** No model provider, API key, network call, or generative rewrite exists
  in this phase. ADR 0007 remains open. Copy states that Coauthor is a local deterministic
  writing workspace and no AI runs by default. Future model features require ADR 0007, explicit
  consent, provenance, and citation-backed advisory output.

## Consequences

- Mock parity mirrors the same rules and schema version 22; the Rust migration test covers
  schema 21→22 with its backup.
- Future provider work can add an optional layer without changing these signals or the offline
  core.
