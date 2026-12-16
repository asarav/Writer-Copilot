# Beginner persona walkthrough

Date: 2026-12-16

Goal: run five first-time-user personas through standard Writer Copilot workflows in the browser
preview at 1440×1000, record usability problems, and fix the real ones. No persona was assumed to
know shortcuts, internal terms, or the Project desk layout before starting.

## Personas and scenarios

### 1. Maya — first-time novelist

Maya has a story idea and has never used a writing app with revisions.

Scenario: open Writer Copilot, choose **New project**, accept the default location, name the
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

## Author audit follow-up (2026-12-16)

A follow-up code and browser-test review of the author journeys (first run, writing loop,
Project desk views, Review/local draft) confirmed two concrete issues and one documentation gap:

- **Platform shortcut hints:** eight dialogs (characters, knowledge, local assistant settings,
  social responses, visual assets, visual boards, world rules, world transitions) showed literal
  `Ctrl/Cmd+Enter` text instead of the platform-aware shortcut label. All now use
  `modShortcut("Enter")`; RTL assertions were updated.
- **Privacy wording:** Context preview said "No content leaves this device." without naming the
  opt-in loopback Local draft panel. The copy now states that nothing leaves the device unless
  the author enables and runs the optional Local draft panel against a loopback address.
- **Learning curve:** the Terms glossary now defines **Local draft** and **Advisory note** so the
  Review section is understandable without reading developer docs.

Verification used the existing Vite mock at `http://localhost:1420` through Playwright Chromium
(desktop widths 1440×1000, 1280×800, 760×900) and RTL. No console errors, non-loopback requests,
clipping, contrast, or focus regressions were found beyond these items; novices still benefit
from the Start here card and Terms glossary.

## Verification

- Five persona scenarios ran through the browser preview in Chromium at 1440×1000.
- `pnpm check` passed after formatting.
- Focused Playwright runs for `e2e/app.spec.ts` and `e2e/product-gaps.spec.ts` passed (11 tests).
- The focused axe test for Start here, Terms, the split dialog, and record search passed.
