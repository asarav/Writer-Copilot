# ADR 0004: Local-first privacy and external-transfer consent

- Status: accepted
- Date: 2026-12-13
- Requirements: offline writing, user-owned projects, future AI/research integrations

## Context

A novel is among the most private things a person can create. The product promises that the
writing desk works offline, that projects are folders the user owns, and that no audience or
service sees the work unless the user chooses. At the same time, later milestones include
optional model-assisted analysis, research, and visual generation.

## Decision

Local-first is the default and the core writing path must never depend on a network service.

- Creating, opening, editing, autosaving, committing, browsing history, restoring, and closing a
  project work fully offline with no account.
- No telemetry, analytics, crash upload, remote logging, or auto-sync is enabled by default.
- A project is a directory. Manuscript revisions, metadata, assets, imports, and exports are
  visible files. Secrets and provider credentials are never stored inside a project by default.
- Any future network or model call is opt-in, scoped to the selected content, and preceded by a
  clear statement of what leaves the machine, to whom, and why.
- External results are recorded with provenance (provider, model, timestamp, prompt/context
  reference, consent state) and are distinguishable from author-written text.
- Removing or revoking a provider must leave the manuscript and local project intact.

## Alternatives considered

- **Cloud-first account model.** Easier sync and collaboration, but incompatible with the
  ownership and offline promise.
- **Opt-out telemetry.** Convenient for product metrics, but a betrayal of the privacy posture.
- **Silent background indexing via cloud APIs.** Improves suggestions, but leaks unpublished work
  and makes the core path network-dependent.

## Consequences

- Sync, collaboration, and cloud backup are explicit future features, not implicit behavior.
- Model integrations need a consent and provenance design before implementation.
- Diagnostics must be user-initiated and reviewable; logs must avoid manuscript text.
- The test suite includes an offline-mode check and must not require network access.
