# Context Preview

The context preview is a read-only, deterministic view of the committed passages and saved
records an author would consider sharing with a future editorial provider. It makes no network,
provider, or model call, writes no files or audit events, and never edits the manuscript or
canon.

## Command and contracts

- Rust command: `get_context_package` (`crates/coauthor-core/src/application/context_package.rs`).
- DTOs in `crates/coauthor-core/src/dto/context_package.rs`: `ContextPackageInput`,
  `ContextSelectionInput`, `ContextSectionKind`, `ContextPackageSource`,
  `ContextPackageEntry`, `ContextPackageSection`, `ContextPackageExclusion`,
  `ContextScopeDocument`, `ContextPackageScope`, `ContextBudgetStatus`, and `ContextPackage`.
  Generated bindings add eleven contract types (287 total).
- No new database table or migration. Schema stays 22; manifest schema stays 1.
- The command is a pure read: it records no audit event and changes no files.

## Input and scope

- `documentIds`: one or more active chapters.
- `selection`: optional inclusive zero-based `startBlock`/`endBlock` range inside one active
  chapter. Setting both `documentIds` and `selection` is rejected. At least one is required.
- `frameId`: optional active narrative frame; omitted means the project default frame.
- `timelineId`: optional active timeline filter for narrative-time records.
- `revealLimit`: optional non-negative reveal-order limit.
- Include flags (`includeStyleProfile`, `includeBriefMetrics`, `includeEntities`,
  `includeFacts`, `includeRelationships`, `includeScenes`, `includeEvents`,
  `includeCharacterStates`, `includeKnowledgeBoundaries`, `includeContinuity`,
  `includeMeaningRecords`, `includeSignals`): booleans, all `false` by default in the DTO.

Validation rejects cross-project ids, missing or archived chapters, chapters with no committed
revision, invalid block ranges, a selection combined with chapter ids, unknown frame/timeline
ids, and oversized scopes. Unsaved recovery drafts are never included.

## Output

`ContextPackage` returns `projectId`, `digest`, `scope`, `sections`, `exclusions`, `warnings`,
`entryCount`, `characterCount`, `estimatedTokens`, `tokenCharacterRatio`,
`warningThresholdTokens`, `maxTokens`, and `budgetStatus`.

- **Order:** manuscript, style profile, brief metrics, entities, facts, relationships, scenes,
  events, character states, knowledge boundaries, continuity, meaning records, editorial
  signals.
- **Manuscript:** committed top-level blocks in block order, with document title, revision id
  and number, block index, and character range. Selection ranges include only the chosen blocks
  and report the rest as excluded.
- **Records:** active, eligible records with provenance record id/kind. Facts, relationships,
  scenes, events, knowledge, meaning records, and signals exclude rejected, superseded, stale,
  or decided records as documented. Timeline/frame/reveal filters apply to scenes, events,
  character states, knowledge boundaries, and meaning records. Reader reveals are limited to
  the selected documents and selection range. Editorial signals are limited to selected
  documents/range and include a selected chapter's metric signal.
- **Exclusions:** `category`, `label`, `count`, and `reason`. Categories cover unselected and
  archived chapters, blocks outside a passage, unsaved recovery drafts (always disclosed),
  sections not included by scope, rejected/superseded/stale records, records outside
  frame/timeline/reveal scope or selection range, decided signals, and unavailable optional
  data such as a missing style profile.
- **Size:** characters are Unicode scalar values; estimated tokens are
  `ceil(characters / 4)`, summed per entry and section. Above 2,000 tokens `budgetStatus` is
  `warning` with the message "This preview is large: about N tokens. Check the target model's
  context limit before sending." Above 12,000 tokens the command returns a validation error and
  never truncates.
- **Digest:** deterministic SHA-256 hex over canonical scope, entries, exclusions, and warnings.
  Equal inputs and data give an equal digest.

## Review surface

`ContextPreviewSection` is the fourth **Review** section in the Project desk, after **Review
queue**, **Editorial signals**, and **Canon overview**.

- The section shows the "No content leaves this device." note, chapter checkboxes with
  committed word counts, labelled **Narrative frame**, **Timeline**, and **Reveal limit**
  selects, and record include checkboxes. Defaults: active chapter (or first committed chapter),
  style profile and brief metrics on, all other flags off.
- A budget card shows estimated tokens, characters, entries, thresholds, and warnings or the
  oversized error message.
- A scope card shows selected documents, revision numbers, frame/timeline, revision policy
  (`committed`), the 4-characters-per-token estimate, and the full scope digest.
- Native `<details>` lists show each included section (manuscript open by default), entries
  with provenance, and every exclusion count/reason.
- Loading, error with retry, empty-project guidance, warning, and oversized-error states are
  explicit. The section uses native form controls and no modal or focus trap. At narrow desktop
  widths the Review section switcher wraps so the Project desk content pane never scrolls
  horizontally.

## Accessibility and testing

- Labelled fieldset/legend, explicit select `aria-label`s, native checkboxes and disclosures,
  and keyboard-focusable controls at 1440×1000, 1024×768, and 760×900 with no horizontal
  overflow or sub-10px text.
- Rust tests cover deterministic read-only output, ordering, selection and scope validation,
  rejected/out-of-scope exclusions, reveal/timeline filters, the 2,000-token warning, the
  12,000-token error, and unchanged audit rows.
- Browser-mock parity tests mirror determinism, read-only behaviour, exclusions, validation,
  warning, and oversized errors. RTL tests cover privacy copy, scope and flag changes, chapter
  switching, empty guidance, exclusions, warning, and error states. Playwright covers scope
  changes, no console errors/external requests, the large-scope warning, and no narrow-width
  pane overflow. Axe scans the Context preview at 1440×1000, 1024×768, and 760×900.

## Advisory notes handoff

The scoped **Local draft** panel keeps raw Copy/Dismiss and shows extracted cited note counts with
**View advisory notes** (switching to the fifth **Review** section) or a no-citations explanation.
The Context preview privacy copy clarifies that no content leaves the device unless the author
enables the opt-in Local draft panel and runs it against a loopback address. See
[advisory-notes.md](advisory-notes.md).

## Non-goals

No provider, model, network request, consent-to-send flow, persisted preview, truncation,
selection-range UI, automatic manuscript or canon change, or external transfer. The preview
itself makes no network call; the optional **Local draft** panel is delivered separately in
Phase 6.3 (ADR 0040) and stays behind app enable and per-project allow. External providers
remain Phase 6.4+ under ADR 0007.
