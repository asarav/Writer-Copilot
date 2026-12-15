# Component Specification: Continuity Analysis

- **Status:** implemented in Phase 3.6
- **Requirements:** NI-002, NI-003, NI-005, NI-008
- **Decision:** [ADR 0024](../adr/0024-continuity-analysis.md)
- **Schema:** version 13, migration `0013_continuity_analysis.sql`
- **Related:** [entity mentions](entity-resolution-and-aliases.md),
  [scenes and events](scenes-and-events.md), [source-grounded search](source-grounded-search.md)

## Responsibility

Point out possible contradictions between author-confirmed facts, scenes, and events. A finding
cites two records, explains the conflict in plain language, shows both sides with their source
passages, and waits for the author. Continuity analysis never edits canon, never changes the
manuscript, and never calls a model.

## Inputs

Every input must be author-confirmed and active.

- Confirmed facts on an active subject entity. An entity-valued fact must reference an active
  entity.
- Confirmed, non-archived scenes on active documents.
- Confirmed, non-archived events.
- Active location entities for set locations, and active participants for event participants.
- Classifications compare the fact frame enum or the scene and event frame IDs and timeline IDs.
  Empty timeline IDs and null timeline IDs are the same timeline.

## Rules

### Fact value conflict

Two confirmed facts on the same subject with the same normalized predicate, frame, and timeline
label, and different normalized values, produce a finding. Predicate, timeline label, and
non-entity value comparison trims, collapses whitespace, and lowercases. Entity values compare
the referenced entity ID.

- If both facts have valid ISO `YYYY-MM-DD` validity windows and those windows overlap, the
  finding is `likely`.
- If either validity window is missing, unparsable, reversed, or incomplete, the finding is
  `possible`.
- If both facts have valid windows and the windows are disjoint, no finding is produced.

### Scene and event location

A linked confirmed, non-archived scene and event in the same frame and timeline, both with set
locations and different location IDs, produce a `likely` finding.

### Participant double booking

Two confirmed, non-archived events in the same frame and timeline that share an active
participant, name different non-null active locations, and have overlapping valid
`YYYY-MM-DD` validity windows produce a `likely` finding. Events missing a valid window, with
invalid or reversed bounds, or with disjoint windows are skipped.

### Snapshot and fingerprint

Each finding stores a plain-language title and explanation snapshot taken at scan time and the
two sorted record references. The fingerprint is deterministic from the rule and those references
and is unique per project.

## States and review

- Scan status: `possible` or `likely`.
- Author resolution: `confirmed` or `dismissed`, terminal.
- A resolution note may contain up to 1,000 characters.
- A scan inserts new open findings, updates changed open findings, deletes open findings whose
  fingerprint vanished, and leaves confirmed or dismissed rows untouched.
- Resolution applies only to `possible` or `likely` findings and sets the review time.
- Scan audit events record counts only. Resolution audit events record the finding ID and status
  only.
- A scan never changes facts, scenes, events, or manuscript text.

## Listing and staleness

`list_continuity_findings` filters by rule and by status `open`, `possible`, `likely`,
`confirmed`, or `dismissed`. Counts ignore the status filter but respect the rule filter. Results
order stably with `likely` before `possible`, then rule and fingerprint. The page limit defaults
to 50 and clamps to 1–100.

Each finding builds two live sides with record kind, title, summary, frame and timeline labels,
and passages. Fact and event passages come from their evidence links. Scene passages come from
the scene anchor's committed revision block range. Passage staleness is recomputed on read and
fails closed on a missing or archived document, a newer revision, a missing revision or block, or
changed text. A finding is stale when a cited record is missing, unconfirmed, archived, or on an
inactive entity.

## Commands

| Command                      | Result                  | Purpose                                      |
| ---------------------------- | ----------------------- | -------------------------------------------- |
| `scan_continuity`            | `ScanContinuityResult`  | Recompute open findings from confirmed rows  |
| `list_continuity_findings`   | `ContinuityFindingList` | Filter, count, and resolve sides and sources |
| `resolve_continuity_finding` | `ContinuityFinding`     | Confirm or dismiss one open finding          |

## Surface

The **Continuity** tab sits after Review in the Project dialog. Its scan button reports inline
feedback. Rule and status filters sit above cards with independent status counts. Each card
shows rule, status, title, explanation, both sides with context labels, and passages with
**Open source**. Stale passages warn and disable the jump. Passage lists show two entries and
expand on request.

The review dialog shows both sides, source actions, an optional note, **Confirm finding**, and a
two-step terminal **Dismiss** that explains dismissal survives rescans. It caps height, scrolls
its body, and keeps the footer visible. A source jump reuses `SourceOpenHandler`; the toast action
**Back to continuity** reopens the Project dialog on Continuity. Every supplied revision ID is
checked before a jump, including anchors without character offsets.

The dialog has six tabs after this slice: Project, Narrative structure, Style profile, Mentions,
Review, and Continuity. At 760×900 the tab row wraps and roving keyboard focus stays intact.
There is no horizontal overflow at 1440×1000, 1280×800, or 760×900, and visible text stays at
10 px or larger.

## Out of scope

Model or semantic inference, implied or missing facts, contradictions across different frames or
timelines, flashback ordering judgments, cross-book continuity, automatic correction or merge,
re-anchoring, canon changes, and batch review actions. Dismissed findings are terminal; there is
no reopen in this slice.
