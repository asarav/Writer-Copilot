# Beginner persona walkthrough

Date: 2026-12-16

Goal: run five first-time-user personas through standard Coauthor workflows in the browser
preview at 1440×1000, record usability problems, and fix the real ones. No persona was assumed to
know shortcuts, internal terms, or the Project desk layout before starting.

## Personas and scenarios

### 1. Maya — first-time novelist

Maya has a story idea and has never used a writing app with revisions.

Scenario: open Coauthor, choose **New project**, accept the default location, name the
project, begin Chapter One, change the chapter title, write a paragraph, add Chapter Two, close
the project from Project desk, and reopen it from the home screen.

Outcome: the project, both chapters, and the written text were still there after reopening.
Issue: after typing, the editor said **Draft saved — Not yet committed**, but the only way to put
the draft into history was the small `Ctrl+S commit` footer hint, which is hidden on narrow
windows. A new writer can reasonably think “Draft saved” means the work is already saved in
history. Fixed with a visible **Save revision** button beside the status whenever text is
uncommitted, plus the clearer `Ctrl+S save revision` hint. The button stays usable while the
automatic draft save runs.

### 2. Theo — worldbuilder

Theo wants to keep characters, places, facts, and scenes linked to the manuscript.

Scenario: open the demo project, create a character named Aster, add and confirm a fact, create a
scene, create an event linked to Aster, then inspect the story graph, timeline, and map.

Outcome: the entity, fact, scene, and event were created and visible in the story graph with no
blocking problems. No issue needed a code change.

### 3. Priya — developmental editor

Priya reviews another writer's project and looks for structural and line-level feedback.

Scenario: add text to a chapter, find a record through **Go to…**, scan chapters for scene
proposals, open the **Review** tab, scan committed text for editorial signals, mark one signal
intentional, then batch reject selected proposal records.

Outcome: Go to search, proposals, editorial signals, source jumps, and batch review completed.
Issue: the batch results listed raw record IDs such as `scene · bbc39d0c-…`, which are not
meaningful to an editor. Fixed by showing the record kind, chapter title, and a short excerpt; for
example `Scene proposal in The Salt Road: “The tide went out at dawn and did not come back.”`

Minor observation: the Review tab starts with **Canon overview**, then **Editorial signals**, then
**Review queue**. All three headings are visible and no action failed, so the order was left
unchanged.

### 4. Daniel — continuity and production editor

Daniel checks a project for contradictions and prepares a production export.

Scenario: open a project with confirmed facts, locations, and linked events, open Project desk →
**Continuity**, run the scan, batch dismiss the open findings, then export the project as DOCX.

Outcome: the continuity scan found both seeded conflicts, batch dismissal completed, and the DOCX
export reported an output path. Issue: continuity batch results also showed raw finding IDs. Fixed
by showing finding titles such as **Conflicting title for Mara** and **Double booking for Mara**.

### 5. Elena — returning author bringing a draft

Elena has an existing manuscript file and wants to bring it in, back it up, and tidy the project.

Scenario: open the demo project, read **Start here** and **Terms**, import a sample manuscript
file, export a project archive, rename the project, split a chapter, close the project, then check
and import the exported archive from the home screen.

Outcome: Start here, Terms, manuscript import, archive export, rename, close, and archive preview
worked. Issue: **Split chapter** opened with an empty **New chapter title** and a disabled
**Split chapter** button with no visible reason. It also made the default chapter look ready while
the action could not run. Fixed by prefilling the split title with `<source chapter> continued`
and showing **Enter a title for the new chapter** if the title is cleared.

Limitation: the browser preview labels archive import as a sample restore, so restored projects do
not contain the original chapters there. Real archive file reading, checksums, and migrations are
covered by the Rust tests and were not exercised through this browser-only walkthrough.

## Issues fixed

| Issue                                                    | Fix                                                                          | Regression coverage                                                            |
| -------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Draft-to-history action was keyboard-hint only           | Visible **Save revision** button for uncommitted text; updated shortcut hint | `app.spec.ts`: visible save button flow                                        |
| Split dialog opened with disabled action and empty title | Default title from source chapter; visible empty-title hint                  | `product-gaps-ui.test.tsx`, `product-gaps.spec.ts`                             |
| Batch results showed raw UUIDs                           | Human-readable labels for Review and Continuity outcomes                     | `product-gaps-ui.test.tsx`, `continuity-view.test.tsx`, `product-gaps.spec.ts` |

## Follow-up author audit

A second browser pass at 1440×1000 and 760×900 checked the post-slice UI as an author would use
it. It fixed these additional issues:

| Issue                                                                                 | Fix                                                                                                                            |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Review stacked Canon overview, Editorial signals, and Review queue in one long scroll | Segmented Review queue (default), Editorial signals, and Canon overview sections with preserved return state and Go-to entries |
| Chapter metrics source jump searched for “Chapter reading metrics”                    | **Open chapter** opens the chapter without a find query; duplicate quote removed                                               |
| Signal status badges were 9.92 px and block IDs were raw `block-N`                    | 11 px metadata badges and 1-based block numbers                                                                                |
| Desktop archive import needed typed paths                                             | **Choose archive** and destination **Browse** pickers; browser **Use sample archive**                                          |
| Duplicate and Relocate accepted empty name or destination                             | Disabled actions with visible destination hint; `Ctrl/Cmd+Enter` submit                                                        |
| Start here step 5 and “Select all eligible” wording were misleading                   | Conditional step 5 copy; **Select all shown**                                                                                  |
| Editor footer wrapped at 760 px                                                       | Hide duplicate word count below 768 px and shortcut hint below 1024 px                                                         |

## Author browser audit (2026-12-16)

A real browser pass ran against the existing Vite mock at `http://localhost:1420` (server left
running) with temporary Playwright Chromium automation. Twelve journeys ran at **1440×1000,
1280×800, and 760×900** — four journeys per viewport: first run, writing loop, all 10 Project desk
views, and Review/Context preview/local assistant. The run recorded 246 structured measurements
and assertions and temporary screenshots for each state. Every audit check reported zero console
errors, zero page errors, and zero non-loopback requests.

### First run and learning curve (all three viewports)

- Home showed the heading **Write the thing** with **New project** and **Open demo project**.
  **New project** opened **Give the work a name.**, focused the **Project name** field, and showed
  **Give the project a name first.** when submitted empty. The dialog fit inside the viewport at
  all three sizes with no horizontal overflow or axe violations.
- Creating **Audit Novel 1440**, **Audit Novel 1280**, and **Audit Novel 760** with location `~`
  opened an empty workspace whose primary action was **Begin Chapter One**, with the copy “This
  project is empty. Start a chapter — the desk will keep every version of it.” The next step is
  clear.
- **Project desk → Overview** showed the **Start here** card and **Terms**. Terms fit at all three
  widths and included the new **Local draft** and **Advisory note** entries. No dialog clipped or
  overflowed.

### Writing loop (all three viewports)

- Typed a new paragraph, observed **Draft saved**, clicked **Save revision**, and observed
  **Revision 2 committed**.
- **Split chapter…** opened from Overview with **The Salt Road continued** prefilled; renaming it
  to **Audit Harbour** created the chapter and returned focus to the workspace.
- Searching for `harbour` returned 2 committed-revision results (one from **Audit Harbour**).
  `Ctrl+K` opened **Go to**, filtering `Timeline` showed the Timeline destination, and Enter opened
  **Narrative structure → Timeline**. `?` opened **Keyboard shortcuts**; Escape closed it.
- Keyboard-only dialog save was verified in **Local assistant settings** with `Ctrl+Enter`
  (the visible hint read “Press Ctrl+Enter to save. Escape closes this dialog.”), and Escape closed
  dialogs with focus kept inside the open dialog.

### Project desk: all 11 views at all three viewports

The **Jump to project view** picker selected each view in turn. At every viewport the active tab
stayed inside the tab row, the dialog and panel stayed inside the viewport, and the document and
panel horizontal overflow were both 0 px. axe (WCAG 2 A/AA) reported 0 violations for all 33
view checks:

| View                | 1440×1000            | 1280×800             | 760×900              |
| ------------------- | -------------------- | -------------------- | -------------------- |
| Overview            | 0 px overflow, axe 0 | 0 px overflow, axe 0 | 0 px overflow, axe 0 |
| Narrative structure | 0 px overflow, axe 0 | 0 px overflow, axe 0 | 0 px overflow, axe 0 |
| World rules         | 0 px overflow, axe 0 | 0 px overflow, axe 0 | 0 px overflow, axe 0 |
| Themes & tone       | 0 px overflow, axe 0 | 0 px overflow, axe 0 | 0 px overflow, axe 0 |
| Research            | 0 px overflow, axe 0 | 0 px overflow, axe 0 | 0 px overflow, axe 0 |
| Visuals             | 0 px overflow, axe 0 | 0 px overflow, axe 0 | 0 px overflow, axe 0 |
| Reveals             | 0 px overflow, axe 0 | 0 px overflow, axe 0 | 0 px overflow, axe 0 |
| Style profile       | 0 px overflow, axe 0 | 0 px overflow, axe 0 | 0 px overflow, axe 0 |
| Mentions            | 0 px overflow, axe 0 | 0 px overflow, axe 0 | 0 px overflow, axe 0 |
| Review              | 0 px overflow, axe 0 | 0 px overflow, axe 0 | 0 px overflow, axe 0 |
| Continuity          | 0 px overflow, axe 0 | 0 px overflow, axe 0 | 0 px overflow, axe 0 |

Phase 6.8 added **Research** after **Themes & tone**; its Playwright and axe checks at all three
sizes report 0 px overflow and 0 violations.

Repeated Tab from the open Overview kept focus inside the dialog and reached the view picker,
Start here controls, Terms, canon/chapter actions, Local assistant settings, archive/import, and
Rename/Duplicate/Relocate/Archive at all three widths. The tab row now wraps all eleven tabs without
horizontal scrolling at every width; the active tab stays visible and the picker lists every view.

### Review, Context preview, and local assistant (all three viewports)

- **Review** sections **Review queue, Editorial signals, Canon overview, Context preview, and
  Advisory notes** were each opened at each width (15 checks): 0 px horizontal overflow and 0 axe
  violations. The section switcher wrapped to two rows at 760px without clipping.
- Context preview showed **No content leaves this device.** together with the clarification that
  the optional Local draft panel sends nothing until the user runs it, then only to a loopback
  address on this computer.
- The local assistant flow verified the off state, settings permission, a cancelled run
  (**Draft cancelled. No text was kept.**), an endpoint failure (**Could not reach the local
  endpoint**) followed by **Retry**, the streamed untrusted draft, **Copy**, **Dismiss**, recent
  draft statuses, the cited-note count, and **View advisory notes**. There was no Apply or Insert
  button, and the mock never sent a non-loopback request.
- `docs/screenshots/local-assistant.png` was refreshed at 1440×1000 from this run, showing the
  template choice, untrusted cited draft, the “2 cited notes saved to Review → Advisory notes”
  handoff with **View advisory notes**, and recent drafts.

### Confirmed defect fixed

**Keyboard shortcuts dialog at 1280×800:** the shortcut list was a scrollable region with no
focusable content, so axe reported `scrollable-region-focusable` (serious) and keyboard users
could not scroll the hidden lower shortcuts. Fixed by making the list a focusable **Shortcut
list** region (`tabIndex={0}`) with the standard vermilion focus outline. Regression coverage:
RTL checks the region and `tabindex`; `keyboard-shortcuts.spec.ts` focuses the list and verifies
PageDown moves `scrollTop`; the accessibility spec now checks the dialog at 1440×1000, 1280×800,
and 760×900. After the fix, all audits report 0 axe violations.

The previously fixed platform-aware `Ctrl/Cmd+Enter` hints (eight dialogs), Context preview
privacy wording, and glossary entries for **Local draft** and **Advisory note** were confirmed in
this pass.

### Friction handled after the audit

- **Local draft below the fold:** on completion, the untrusted draft section now calls
  `scrollIntoView({ block: "nearest", behavior: "auto" })` so the full draft and saved-note
  handoff are visible without manual scrolling. The scroll is instant (no motion), and the draft
  region still announces through its live region. RTL checks the call; Playwright asserts the
  Local draft text is in the viewport after completion.
- **Icon-only toolbar at 760×900:** the seven top-bar actions now show an editorial hover/focus
  label (with the keyboard shortcut where one exists) while keeping their accessible names and
  the existing responsive text labels at wider widths. Playwright checks the hover label at
  760px; the sidebar keeps labeled **Go to…**, **Search manuscript**, **History & snapshots**, and
  **Keyboard shortcuts** actions.
- **Project-created toast overlap:** removed the redundant “is ready” toast from new-project
  creation. The workspace heading, project name, and empty-state **Begin Chapter One** action
  already confirm the new project. A 760×900 Playwright test checks that no toast is present when
  the Project desk and Terms dialog open after creation.

### Aesthetics observed

- Warm paper, ink, and vermilion hierarchy held up in every view; long excerpts and Review
  section buttons wrapped cleanly. axe color-contrast warnings seen while dialog entrance
  animations were mid-flight disappeared once the animations settled, so they were not defects.

## Follow-up author pass (2026-12-17)

A second real-browser pass ran at 1440×1000, 1280×800, and 760×900 through Home, the editor,
Project desk Overview, Terms, Review queue, Editorial signals, Context preview, Local draft,
Advisory notes, source passage return, Keyboard shortcuts, Go to, the 760px toolbar tooltip, and
Terms at 760px. Results: 0 px horizontal overflow at all three widths, 0 console/page errors,
0 non-loopback requests, and the new friction fixes held (draft auto-scroll, toolbar hover label,
no project-created toast).

Observations from this pass:

- The writing surface remains calm and readable; the editor, status bar, and sidebar hierarchy
  are clear at all three widths.
- Fixed in the UX friction follow-up commit (2026-12-17): the Project desk tab strip now wraps
  all eleven tabs without horizontal scrolling at 1440×1000 and 1280×800, and the view picker no
  longer covers a tab label.
- Fixed in the UX friction follow-up commit (2026-12-17): Advisory note decision controls now sit
  in the note header and the card uses a two-column layout, so the controls and cited excerpts
  are visible without scrolling at 1440×1000 and 1280×800.
- Fixed in the UX friction follow-up commit (2026-12-17): the 760px icon tooltip now sits inside
  the header band and never covers the formatting toolbar.
- The selected template description was moved below the template picker in Phase 6.6 so authors
  can understand a template without opening the disclosure.
- Remaining product gaps are recorded in `docs/planning/product-assessment.md`: creative
  external providers (6.4, gated), publication export, workflow throughput, and native Windows
  smoke/performance CI.

## Author audit and Phase 6.7 pass (2026-12-17)

A temporary Playwright Chromium audit against `http://localhost:1420` ran at 1440×1000,
1280×800, and 760×900 with fresh mock state. It covered Home, the editor write and commit loop
(typed a paragraph and committed revision 2), Project desk Review signals (scanned and saw the
possible cliché signal), Local assistant settings and project permission, a cited Summarize
scope draft, Advisory notes source excerpts and header decisions, all eleven Project desk views
through the view picker, and the toolbar position at 760px.

- **Overflow:** 0 px page horizontal overflow at all three widths; 0 px dialog and panel
  horizontal overflow across all three prototype checks and all eleven Project desk views
  (panel widths 838 px at 1440×1000 and 1280×800, 670 px at 760×900).
- **Visibility:** Advisory note decision buttons stayed in the card header and both cited
  excerpts stayed inside the panel without scrolling at 1440×1000 and 1280×800 (decision bottom
  475 px against panel bottom 876 px and 676 px). The 760×900 layout wrapped without clipped
  controls.
- **Errors and privacy:** 0 console errors, 0 page errors, and 0 non-loopback requests at all
  three widths. The toolbar stayed at 58 px and the 760px tooltip did not overlap it.
- **Findings:** no new UI, copy, focus, readability, or learning-curve defect was confirmed. The
  three `a5fcff4` friction fixes held: wrapped Project desk tabs, visible Advisory note controls
  and excerpts, and a tooltip clear of the formatting toolbar. Remaining learning-curve and
  workflow observations are recorded under product assessment (guided setup, batch signals/canon
  review, project-wide replace, and asset replacement remain absent).

## Verification

- Five persona scenarios ran through the browser preview in Chromium at 1440×1000.
- `pnpm check` passed after formatting.
- Focused Playwright runs for `e2e/app.spec.ts` and `e2e/product-gaps.spec.ts` passed (11 tests).
- The focused axe test for Start here, Terms, the split dialog, and record search passed.
- The 2026-12-16 audit ran 12 Playwright journeys at 1440×1000, 1280×800, and 760×900 with
  zero console errors, zero non-loopback requests, and zero axe violations after the Keyboard
  shortcuts fix. `pnpm check`, `pnpm contracts:check`, `pnpm build`, `pnpm test:e2e`, and
  `pnpm test:a11y` passed on the final change.
- The UX friction follow-up was verified in Chromium at 1440×1000, 1280×800, and 760×900 with
  0 px horizontal page overflow, 0 console errors, 0 non-loopback requests, no tab-strip
  horizontal overflow, advisory decision controls and cited excerpts visible without scrolling,
  and no tooltip/toolbar overlap. All five gates passed on the final change.
