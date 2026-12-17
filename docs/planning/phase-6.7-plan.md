# Phase 6.7 Plan: Context-Grounded Creative Analysis

- **Date:** 2026-12-17
- **Status:** delivered
- **Decisions:** ADR 0043, ADR 0041, ADR 0040, ADR 0007
- **Schema:** 26 (`0026_creative_analysis.sql`); project manifest stays 1
- **Surfaces:** **Review** → **Context preview** → **Local draft**; **Review** → **Advisory notes**

## Scope and acceptance criteria

1. Two local templates join the existing set, and all seven templates use version 4:
   - `explore_creative_angles` (\"Explore creative angles\") explores conceptual and execution
     originality, worldbuilding, interest, surprise, distinctiveness, creative combinations,
     convention use, and internal repetition, using only the selected project scope for comparison;
   - `suggest_story_directions` (\"Suggest story directions\") offers materially different
     directions for the selected scene, idea, or conflict with the current function, implications,
     risks, and tradeoffs.
2. Creative templates request `NOTE / DIMENSION / OBSERVATION / SUGGESTION / ALTERNATIVES /
UNCERTAINTY / SOURCES` and keep the base prompt's delimited untrusted data, citation-only,
   observation/suggestion separation, and no-rewrite rules. Missing creative fields become
   \"Not stated by the model\" for creative templates. Fields stay optional for older templates and
   stored notes.
3. Schema 26 rebuilds `intelligence_runs`, `intelligence_suggestions`, and `advisory_notes` to widen
   template id checks, adds nullable bounded columns `dimension` (80), `alternatives` (1200), and
   `uncertainty` (600) to `advisory_notes`, and preserves existing rows and indexes. Migration runs
   with foreign keys disabled, then re-enables them and checks `PRAGMA foreign_key_check`. Schema 25
   projects upgrade with a pre-migration backup.
4. The parser stays tolerant of markdown and case, strips citation tokens from display text,
   sanitizes control characters, bounds every field, keeps 1–6 notes, requires a valid anchor, and
   ignores uncited output. No prompt or response body is stored in audit payloads or extra rows.
5. **Review → Advisory notes** keeps filters, decisions, and source jumps. Cards show compact
   **Dimension**, **Alternatives**, and **Uncertainty** blocks when present. Decision buttons stay
   in the card header and cited excerpts stay visible without scrolling at 1440×1000 and 1280×800.
   **Local draft** lists all seven templates with the selected description and instructions, and
   states that creative outputs are exploratory interpretations.
6. Guardrails: no universal creativity score or ranking, no trope defect label, no wholly
   original/copied claim, no external provider or upload, no automatic manuscript/canon edit, and no
   Apply/insert action.
7. Rust, mock parity, RTL, Playwright, and axe tests cover the templates, parser, migration, and
   author flow. The five gates stay green.

## Schema 26

`0026_creative_analysis.sql` rebuilds three tables with widened template id checks and copies all
rows:

- `intelligence_runs` and `intelligence_suggestions`: add `explore_creative_angles` and
  `suggest_story_directions` to the template id check.
- `advisory_notes`: adds both template ids and nullable `dimension`, `alternatives`, and
  `uncertainty` columns with length checks.

All existing indexes are recreated. `Database::open` disables foreign keys only while migrations
run, re-enables them, and fails if `PRAGMA foreign_key_check` returns any row.

## Prompt and parser boundary

- The base instructions list the full field format and note that creative fields are included when
  the template asks for them. Each creative template requires a dimension, evidence from cited
  `[C#]` labels, at least one alternative or direction, and explicit uncertainty or limits.
- Creative prompts forbid scores, rankings, originality verdicts, and trope defect labels. They ask
  for exploratory interpretation grounded in the selected scope only.
- The parser handles markdown and case variants, strips citation tokens from every field, sanitizes
  control characters, applies bounds (title 120, observation/suggestion/alternatives 1200,
  dimension 80, uncertainty 600, excerpt 600), caps six notes and eight anchors, and ignores output
  without a valid anchor.
- Creative templates fill missing creative fields with \"Not stated by the model\"; older templates
  leave them null when the model does not provide them.

## Verification

- Rust: template list count 7 and version 4; creative template descriptions and instructions;
  parser tolerance, bounds, citations, defaults, and anchor-only storage; schema 25→26 upgrade
  preserves existing data, accepts new template ids and bounded fields, and rejects overlong or
  invalid values; fresh schema 26; no manuscript/canon mutation.
- Mock: template list and deterministic cited creative drafts for both templates; creative fields in
  extracted notes; schema 25→26 normalization preserves old note fields as null.
- RTL: Local draft lists seven templates and creative copy; Advisory notes render the compact
  creative blocks and keep decisions in the header; copy note includes creative fields.
- Playwright: run both creative templates, open **Advisory notes**, confirm cited notes with
  dimension, alternatives, and uncertainty; no external requests, console errors, or apply/insert.
- axe: Local draft and Advisory notes at 1440×1000, 1280×800, and 760×900.
- Gates: `pnpm check`, `pnpm contracts:check`, `pnpm build`, `pnpm test:e2e`, `pnpm test:a11y`.
