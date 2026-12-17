# Creative Analysis

Phase 6.7 adds exploratory creative analysis through the existing loopback-only local assistant.
It adds no provider, score, ranking, or automatic edit. Results are cited **Review → Advisory
notes** with explicit dimension, alternatives, and uncertainty.

## Local templates (version 4)

All seven templates are version 4. Two are new:

- **Explore creative angles** (`explore_creative_angles`) looks at conceptual and execution
  originality, worldbuilding, interest, surprise, distinctiveness, creative combinations,
  convention use, and internal repetition. It compares only within the selected project scope.
- **Suggest story directions** (`suggest_story_directions`) offers materially different directions
  for the selected scene, idea, or conflict. It names the current function, implications, risks,
  and tradeoffs.

The selected template description shows below the picker in **Review → Context preview → Local
draft**, and the full inspectable instructions are available in the panel. The panel states that
creative templates offer exploratory interpretations, not scores or originality verdicts.

## Output format and parsing

Creative templates request:

`NOTE / DIMENSION / OBSERVATION / SUGGESTION / ALTERNATIVES / UNCERTAINTY / SOURCES`

The base prompt keeps context delimited as untrusted reference data, requires `[C#]` citations,
and forbids rewrites, scores, rankings, originality verdicts, and trope defect labels. The parser
stays tolerant of markdown and case, strips citation tokens from display text, sanitizes control
characters, and bounds text:

- title: 120 characters
- dimension: 80 characters
- observation, suggestion, alternatives: 1200 characters each
- uncertainty: 600 characters
- source excerpt: 600 characters

It keeps up to six notes and eight anchors per note and stores a note only when at least one valid
anchor exists. For creative templates, a missing creative field becomes \"Not stated by the
model\". Old templates and old stored notes keep null creative fields.

## Schema 26 and migration

`0026_creative_analysis.sql` rebuilds `intelligence_runs`, `intelligence_suggestions`, and
`advisory_notes` with widened template id checks and adds nullable bounded columns `dimension`,
`alternatives`, and `uncertainty` to `advisory_notes`. Existing rows and indexes are preserved.
`Database::open` disables foreign keys only while migrations run, re-enables them, and runs
`PRAGMA foreign_key_check` before use. Schema 25 projects upgrade with a pre-migration backup. The
project manifest stays schema 1.

## Advisory notes UI

**Review → Advisory notes** shows compact **Dimension**, **Alternatives**, and **Uncertainty**
blocks when present. Decision buttons stay in the card header, and cited excerpts stay visible
without scrolling at 1440×1000 and 1280×800. Filters, source jumps, decisions, and the Copy note
text include the creative fields. No Apply/insert action exists.

## Trust boundary and guardrails

- No universal creativity score or ranking.
- No defect label for tropes or familiar conventions.
- No claim that text is wholly original or copied.
- No external provider, originality database, upload, telemetry, or API key.
- No automatic manuscript or canon edit, and no prompt/response body in audit or extra rows.
