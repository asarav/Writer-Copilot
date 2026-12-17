# Editorial Signals

Editorial signals are deterministic, offline observations over active committed revisions. They
never change the manuscript, never call a model, and never claim a quality score.

## Schema 22, widened in schema 25

`editorial_signals` stores project, document, revision, block, character range, rule, detail,
excerpt, status (`open`, `intentional`, `dismissed`), created/updated/reviewed timestamps. Scans
replace open signals, keep terminal decisions, and mark changed anchors stale on read. Schema 25
rebuilds the table to allow the Phase 6.6 rules while preserving existing rows and indexes.

## Rules

The fixed threshold set is ruleset version 2 (`EDITORIAL_RULESET_VERSION`), recorded in scan audit
metadata. Changing a threshold requires a version change.

- `long_paragraph`: paragraphs over 180 words.
- `long_sentence`: sentences over 45 words.
- `repeated_opening`: three consecutive sentences with the same first word.
- `filler_phrase`: fixed list of possible filler phrases.
- `cliche_phrase`: fixed list of 24 familiar phrases, reported once per phrase per paragraph as a
  possible cliché observation, not a defect.
- `repeated_phrase`: a four-word phrase appearing in at least three paragraphs of one chapter,
  reported at its first occurrence with the paragraph count (up to eight per chapter).
- `chapter_metrics`: average sentence length and dialogue share, shown as information only.

## Commands and surface

`scan_editorial_signals`, `list_editorial_signals`, and `resolve_editorial_signal` (intentional or
dismissed). The **Editorial signals** section lives in the Review tab; the Project desk keeps eleven tabs,
filters by rule/status, opens the exact source, and marks terminal decisions. No provider calls
or network requests exist. ADR 0007 fixes the provider boundary; no provider is implemented.
The deterministic editorial brief ([ADR 0038](../adr/0038-deterministic-editorial-brief.md))
reuses these metrics and open-signal counts in Project desk Overview. Phase 6.6 contextual prose
and style guidance is described in [`prose-style-checks.md`](prose-style-checks.md).
