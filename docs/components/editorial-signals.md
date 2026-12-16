# Editorial Signals

Editorial signals are deterministic, offline observations over active committed revisions. They
never change the manuscript, never call a model, and never claim a quality score.

## Schema 22

`editorial_signals` stores project, document, revision, block, character range, rule, detail,
excerpt, status (`open`, `intentional`, `dismissed`), created/updated/reviewed timestamps. Scans
replace open signals, keep terminal decisions, and mark changed anchors stale on read.

## Rules

The fixed threshold set is ruleset version 1 (`EDITORIAL_RULESET_VERSION`), recorded in scan audit
metadata. Changing a threshold requires a version change.

- `long_paragraph`: paragraphs over 180 words.
- `long_sentence`: sentences over 45 words.
- `repeated_opening`: three consecutive sentences with the same first word.
- `filler_phrase`: fixed list of possible filler phrases.
- `chapter_metrics`: average sentence length and dialogue share, shown as information only.

## Commands and surface

`scan_editorial_signals`, `list_editorial_signals`, and `resolve_editorial_signal` (intentional or
dismissed). The **Editorial signals** section lives in the Review tab, keeps ten Project tabs,
filters by rule/status, opens the exact source, and marks terminal decisions. No provider calls
or network requests exist. ADR 0007 fixes the provider boundary; no provider is implemented.
The deterministic editorial brief ([ADR 0038](../adr/0038-deterministic-editorial-brief.md))
reuses these metrics and open-signal counts in Project desk Overview.
