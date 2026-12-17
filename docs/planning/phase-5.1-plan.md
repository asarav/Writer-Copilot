# Phase 5.1 Plan: Visual Library Foundation

- **Status:** delivered; schema version 19, ADR 0030, six commands, **Visuals** Project tab, tests,
  accessibility, and delivery docs
- **Date:** 2026-12-16
- **Requirements:** VZ-001, VZ-002
- **Decision:** [ADR 0030](../adr/0030-visual-assets-and-publication-rights.md)
- **Component:** [Visual asset lifecycle](../components/visual-asset-lifecycle.md)

## Goal

Give the author a local visual library for imported reference and production images. Each asset
records where it came from, which story entities it relates to, whether the author approves it as
visual canon, and — independently — whether its publication rights are cleared. Everything stays
on the local computer. No external request, retrieved image, image generation, automatic asset
selection, or automatic approval exists in this slice.

## Scope

- Schema version 19: `visual_assets` and `visual_asset_entities` with checks, foreign keys,
  indexes, v18→v19 pre-migration backup, upgrade, and constraint tests.
- Rust domain, DTO, and application rules for local imports, provenance, lifecycle, independent
  publication review, entity links, read-only content, audit, and project isolation.
- Six Tauri commands, regenerated ts-rs contracts, typed frontend bridge entries, and query keys.
- Browser mock `lib/mock/assets.ts` with schema 18→19 load migration, deterministic seeded sample
  assets, project persistence, and parity tests.
- **Visuals** Project tab after **Themes & tone** with scrollable ten-tab strip and visible scroll
  affordance when tabs exceed width.
- Focused UI files `visual-asset-model.ts`, `visual-asset-card.tsx`,
  `visual-asset-dialogs.tsx`, and `visual-assets-view.tsx`.
- RTL, Playwright `visual-assets.spec.ts`, axe coverage at three desktop sizes, browser audit,
  docs, commits, push, and five green CI jobs.

## Non-goals

No SVG/GIF/other format imports, image editing, image replacement after import, deletion, retrieved
or generated images, provider/model calls, external requests, file-system watching, automatic
canon or rights approval, automatic entity linking, visual canon boards, mood boards, graphs,
timelines, maps, or changes to the manuscript or unrelated records. No cloud sync, collaboration,
or mobile layout.

## Data model (schema 19)

`visual_assets`: `id` (UUIDv7), `project_id`, `title` (trimmed non-empty, ≤200), `asset_type`
(`character`, `location`, `environment`, `scene`, `event`, `object`, `map`, `diagram`,
`mood_board`, `storyboard`, `cover`, `interior_illustration`, `promotional`, `other`), `origin`
(`imported`, `retrieved`, `generated`, `application_rendered`; currently always `imported`),
`lifecycle_status` (`reference`, `exploratory`, `candidate`, `approved`, `production_ready`,
`published`, `superseded`), `publication_status` (`unreviewed`, `approved`, `not_approved`),
`publication_note`, `publication_reviewed_at`, `description` (≤4000), `alt_text` (≤500),
`file_path` (project-relative, unique), `original_file_name` (basename only, ≤500), `content_hash`
(SHA-256, 64 hex), `mime_type` (`image/png`, `image/jpeg`, `image/webp`), `byte_size` (>0,
≤12 MiB), optional `source_url` (http/https, ≤2000), `creator` (≤200), `attribution` (≤1000),
`license` (≤500), `restrictions` (≤2000), optional future-origin `provider`, `model`, `prompt`,
`generation_settings`, and `created_at`/`updated_at`.

`visual_asset_entities`: `project_id`, `asset_id`, `entity_id`, `created_at`; composite primary
key `(asset_id, entity_id)`, cascading asset delete, restrictive entity delete, project/entity
index. Rust validates active same-project entities on writes and reads resolve archived entities
with kind and an explicit archived label. Editing replaces links atomically.

Indexes cover project/lifecycle, project/type, project/title (case-insensitive stable order), and
project/entity link lookup.

## Commands and contracts

- `list_visual_assets` → `VisualAsset[]` in stable order `title COLLATE NOCASE, created_at, id`;
  includes linked entities and `file_available`; a missing file never breaks listing.
- `import_visual_asset { input: ImportVisualAssetInput }` → `VisualAsset`.
- `update_visual_asset { input: UpdateVisualAssetInput }` → `VisualAsset`.
- `set_visual_asset_lifecycle { input: SetVisualAssetLifecycleInput }` → `VisualAsset`.
- `review_visual_asset_publication { input: ReviewVisualAssetPublicationInput }` → `VisualAsset`.
- `get_visual_asset_content { assetId }` → `VisualAssetContent { mimeType, dataBase64 }`.

Generated contracts live under `packages/contracts/src/generated/` and are exported through the
contracts barrel (228 types total after this slice). The browser mock mirrors all six commands.

## Local storage and validation

- Accept only PNG (`89 50 4E 47 0D 0A 1A 0A`), JPEG (`FF D8 FF`), and WebP (`RIFF....WEBP`) by
  magic bytes, not file extension. Reject SVG, GIF, empty, unknown, and >12 MiB files with clear
  validation messages.
- Read the chosen local file, hash it with SHA-256, and copy it atomically with sibling temp file
  and sync to `assets/images/<asset-id>/<asset-id>.<ext>`.
- Insert the row and entity links in one transaction. A failed insert removes the copied asset
  directory; a failed file write creates no row.
- Store only the basename as `original_file_name`; never store absolute source paths or serve
  arbitrary paths or remote URLs.
- Trim and bound text; reject control characters except newlines and tabs; source URL must start
  with `http://` or `https://`; reject duplicate entity IDs and entities that are not active in the
  same project.
- Content reads verify the asset belongs to the current project, accept only a safe relative path
  under `assets/images/`, return bytes as base64 with MIME type, and return a clear missing-file
  error without breaking the gallery. No audit or write occurs on read.

## Lifecycle and publication rules

- Creative approval (lifecycle) is independent of publication-rights approval. Story canon and
  publication clearance are separate actions and separate fields.
- Allowed lifecycle movement: `reference`, `exploratory`, `candidate`, and `approved` can be set
  from any non-superseded status (including explicit approval from reference). `production_ready`
  requires current `approved`, `production_ready`, or `published`. `published` requires current
  `approved` or `production_ready` **and** `publication_status = approved`. `superseded` requires
  current `approved`, `production_ready`, or `published`; `superseded` is terminal for edit,
  lifecycle, publication, and link changes. Setting the current status again is rejected.
- Publication review sets `unreviewed`, `approved`, or `not_approved`, stores the bounded optional
  note and review timestamp (`NULL` for unreviewed), and updates `updated_at`. Changing away from
  `approved` while the asset is `published` is rejected with a message to move the lifecycle out
  of Published first.
- Editing provenance fields (`source_url`, `creator`, `attribution`, `license`, `restrictions`)
  resets publication status to `unreviewed`, clears the note, and clears the review timestamp.
  Non-provenance metadata/entity edits preserve publication review. Editing provenance while the
  asset is `published` is rejected until the lifecycle moves out of Published.
- Every write is transactional, project-isolated, audited (`visual_asset.imported`,
  `visual_asset.updated`, `visual_asset.lifecycle_changed`, `visual_asset.publication_reviewed`),
  and leaves manuscript text and unrelated records unchanged.

## Browser mock parity

`apps/desktop/src/lib/mock/assets.ts` mirrors validation messages, lifecycle/publication rules,
entity link checks and archived labels, ordering, missing-file behavior, and content reads.
`MockProject` keeps the manifest `schemaVersion` at `1` and adds internal
`databaseSchemaVersion` (migrated from 18 to 19 on load). Existing stored projects without
visual assets are upgraded once with deterministic sample assets and sample content in
`visualAssetContents`; already-migrated projects are not reseeded. Seed assets are three valid
PNG images: **Chart of the missing road** (map, reference, rights unreviewed), **Mara at the
tideline** (character, approved, rights cleared), and **The house that moved** (environment,
candidate, rights not cleared). Browser import accepts a PNG/JPEG/WebP data URL from the file
chooser or sample selector, or a plausible local image path; it validates magic bytes, size, and
format and stores content per asset.

## UI

- Add **Visuals** after **Themes & tone** in the data-driven ten-tab Project dialog, preserving the
  conditional scroll buttons, single-row roving tabs, and active tab scroll-into-view behavior.
- `Visuals` header explains local images, provenance, separate canon and publication decisions,
  and that nothing is fetched or generated automatically.
- Type and canon-status filter chips with independent counts, **All** options, active states,
  **Showing X of Y** summary, **Reset filters** when active, empty new-project state, and no-match
  state.
- Gallery cards use a framed editorial thumbnail, type chip, distinct **Canon:** lifecycle badge
  (ink/vermilion) and **Rights:** publication badge (moss/brass/vermilion with shield icon),
  title, description snippet, size, linked entity chips with `(archived)` labels, missing-file
  placeholder, **View details**, and **Edit** (or a read-only superseded note). Images use
  `altText` or the title as fallback; missing/error content never breaks the grid.
- Detail dialog shows larger preview and metadata: type, origin, lifecycle, publication status,
  note, last reviewed time, description, alt text, original file name, MIME type, byte size,
  creator, attribution, license, restrictions, source URL, SHA-256, relative path, timestamps,
  linked entities, and future provider/model/prompt/settings fields when present.
- Detail separates **Story canon** ("Marks whether this image is approved as visual canon for the
  story. It does not grant publication rights.") from **Publication rights** ("Separate from story
  canon. Confirm that you have the rights to publish this image before clearing it."). Lifecycle
  buttons show every valid target except the current status, disable gated targets with visible
  helper copy, and open a plain **Supersede visual asset?** confirmation explaining permanent
  read-only history. Publication controls provide a note field, **Clear for publication**, **Not
  cleared**, and **Reset to Unreviewed**, disabled for published assets with guidance to move out
  of Published first.
- Import and edit dialogs include image chooser (desktop native PNG/JPEG/WebP file picker showing
  the basename; browser file input plus three sample images), title, type, alt text, description,
  active-entity picker with filter and selected chips, creator, source URL, attribution, license,
  and restrictions. Archived links are shown read-only and removed on save because writes accept
  active entities only. Editing provenance warns that review resets; published assets disable
  provenance fields with guidance. Superseded assets open read-only.
- First-field focus, `Ctrl/Cmd+Enter` save, inline `role="alert"` errors, Escape close with focus
  return, nested Escape closing only the supersede confirmation, loading/error/empty/no-match
  states, and viewport-fit scrolling (`max-h-[calc(100dvh-2rem)] overflow-y-auto scroll-thin`).
- Form fields, badges, and helper text stay at 10 px or larger. All non-provenance changes still
  keep provenance reset messaging accurate.

## Tests

- Rust: migration fresh/v18→v19 backup/upgrade/constraints; validation (title, bounds, control
  chars, URL scheme, note); PNG/JPEG/WebP magic bytes, SVG/unknown/oversize rejection; basename and
  path safety; atomic rollback/no orphan directory; content hash/size; active entity links,
  archived labels, duplicate rejection, atomic replacement; lifecycle gating and terminal
  supersede; independent publication review; provenance reset and published provenance lock;
  audit; isolation; ordering; missing file list/content behavior; no unrelated mutations (19 tests
  in the visual suite; workspace total below).
- Mock parity: `src/lib/mock/assets.test.ts` (9 tests) covering seeds, migration once, validation,
  imports, provenance reset, links, lifecycle/rights, missing files, isolation, and unchanged
  manuscripts/entities.
- RTL: `src/features/workspace/visual-assets.test.tsx` (7 tests) covering seed badges, filters,
  counts, reset/no-match, empty project, import validation/sample/entity/Ctrl+Enter, focus return,
  provenance reset/preserve, link replace and archived removal, lifecycle/publication gating,
  supersede lock, and missing-file state.
- Playwright `e2e/visual-assets.spec.ts`: full author flow (create entity, import, link, canon
  approval, rights clearance, publication, reload persistence), provenance reset on edit,
  supersede confirmation/read-only lock, filters/reset, missing-file mutation and reload, and
  no console/page errors, external requests, document overflow, clipped actions, or sub-10 px
  text at 1280×800 and 760×900.
- Accessibility: `e2e/accessibility.spec.ts` extends Visuals gallery and import/detail dialogs to
  1440×1000, 1280×800, and 760×900.
- Affected tab specs updated for the added **Visuals** tab and assert its order/roving navigation.

## Docs and delivery

Update visual-asset specification, data model, ADR index, roadmap, traceability (VZ-001 and VZ-002
implemented; VZ-003 planned for 5.2/5.4; VZ-004/VZ-005 deferred), deferred work, handoff, README,
AGENTS, CHANGELOG, WORKLOG, and run `pnpm agents:sync`. Run `pnpm format`, `pnpm check`,
`pnpm contracts:check`, `pnpm build`, `cargo test --workspace`, `pnpm test:web`, `pnpm test:e2e`,
`pnpm test:a11y`, and `git diff --check`. Commit in slices (audit/cleanup; backend/contracts/mocks;
UI/tests/docs), push `main`, verify all five CI jobs green, stop the dev server, and delete
temporary screenshots/scripts.
