import { expect, openDemo, test } from "./support/fixtures";

test("shows honest local copy, the Start here card, and Terms in Overview", async ({ page }) => {
  await openDemo(page);
  await page.getByRole("button", { name: "Project desk" }).click();
  const project = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await expect(project).toBeVisible();
  await project.getByRole("tab", { name: "Overview" }).click();
  await expect(project.getByRole("heading", { name: "A local writing workspace" })).toBeVisible();
  await expect(project.getByText(/No AI runs by default/i)).toBeVisible();

  await project.getByRole("button", { name: "Terms" }).click();
  const terms = page.getByRole("dialog", { name: "Terms" });
  await expect(terms).toBeVisible();
  await expect(terms).toContainText("Canon");
  await expect(terms).toContainText("Rights");
  await expect(terms).toContainText("Evidence");
  await page.keyboard.press("Escape");
  await expect(terms).toBeHidden();

  await project.getByRole("button", { name: "Dismiss Start here card" }).click();
  await expect(project.getByText("Start here card dismissed")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(project).toBeHidden();
  await page.getByRole("button", { name: "Project desk" }).click();
  const reopened = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await expect(reopened.getByText("Start here card dismissed")).toBeVisible();
});

test("searches records in Go to and opens the owning surface", async ({ page }) => {
  await openDemo(page);
  await page.keyboard.press("Control+k");
  const palette = page.getByRole("dialog", { name: "Go to" });
  const input = palette.getByRole("combobox", { name: "Find a destination" });
  await input.fill("Saltmere");
  const option = palette.getByRole("option", { name: /Saltmere/i }).first();
  await expect(option).toBeVisible();
  await expect(palette.getByText("Record · Entity").first()).toBeVisible();
  await input.press("Enter");
  await expect(palette).toBeHidden();
  const entities = page.getByRole("dialog", { name: "Entities" });
  await expect(entities).toBeVisible();
  await expect(entities.getByRole("heading", { name: "Saltmere" })).toBeVisible();
});

test("scans editorial signals in Review, keeps a decision, and returns to source", async ({
  page,
}) => {
  await openDemo(page);
  const editor = page.locator(".tiptap");
  await editor.click();
  await editor.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("This was very cold in the very long harbour.");
  await page.keyboard.press("Control+s");
  await expect(page.getByRole("status")).toContainText(/Revision 2 committed/, {
    timeout: 10_000,
  });

  await page.getByRole("button", { name: "Project desk" }).click();
  const project = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await expect(project).toBeVisible();
  await project.getByRole("tab", { name: "Review" }).click();
  await project.getByRole("button", { name: "Editorial signals" }).click();
  await project.getByRole("button", { name: "Scan committed text" }).click();
  await expect(project.getByRole("status")).toContainText(/Scan complete/i);
  const signal = project
    .getByRole("listitem")
    .filter({ hasText: "Possible filler phrase" })
    .first();
  await expect(signal).toBeVisible();
  await signal.getByRole("button", { name: "Mark intentional" }).click();
  await expect(project.getByText(/Intentional 1/)).toBeVisible();
  await signal.getByRole("button", { name: "Open source" }).click();
  await expect(project).toBeHidden();
  await expect(page.getByRole("button", { name: "Back to review" })).toBeVisible();
  await page.getByRole("button", { name: "Back to review" }).click();
  await expect(project).toBeVisible();
  await expect(project.getByRole("tab", { name: "Review" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(project.getByRole("heading", { name: "Editorial signals" })).toBeVisible();
});

test("batch rejects selected review items and reports per-item results", async ({ page }) => {
  await openDemo(page);
  await page.getByRole("button", { name: "Open Scenes & events" }).click();
  const drawer = page.getByRole("dialog", { name: /Scenes & events/i });
  await drawer.getByRole("tab", { name: "Proposals" }).click();
  await drawer.getByRole("button", { name: "Scan chapters" }).click();
  await expect(drawer.getByText("Scene proposal").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();

  await page.getByRole("button", { name: "Project desk" }).click();
  const project = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await expect(project).toBeVisible();
  await project.getByRole("tab", { name: "Review" }).click();
  await project.getByRole("button", { name: "Scene proposal" }).click();
  await project.getByRole("button", { name: "Select all shown" }).click();
  await expect(project.getByText(/\d+ selected/)).toBeVisible();
  await project.getByRole("button", { name: "Reject selected" }).click();
  const batch = page.getByRole("dialog", { name: "Reject selected review items" });
  await expect(batch).toBeVisible();
  await batch.getByLabel(/Optional note/i).fill("Batch reject test");
  await batch.getByRole("button", { name: "Reject selected" }).click();
  const results = page.getByRole("dialog", { name: "Batch results" });
  await expect(results).toBeVisible();
  await expect(results.getByRole("status")).toContainText(/updated/i);
  await results.getByRole("button", { name: "Close", exact: true }).click();
});

test("exports DOCX and a project archive, then restores an archive from Overview", async ({
  page,
}) => {
  await openDemo(page);
  await page.getByRole("button", { name: "Export project" }).click();
  const exportDialog = page.getByRole("dialog");
  await exportDialog.getByRole("radio", { name: /DOCX/i }).check();
  await exportDialog.getByRole("button", { name: "Export project" }).click();
  await expect(exportDialog.getByText(/exports\/.*\.docx/)).toBeVisible();
  await exportDialog.getByRole("button", { name: "Close", exact: true }).click();

  await page.getByRole("button", { name: "Project desk" }).click();
  const project = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await project.getByRole("tab", { name: "Overview" }).click();
  await project.getByRole("button", { name: "Export project archive" }).click();
  await expect(project.getByText(/Archive ready: exports\/.*\.coauthorarchive/)).toBeVisible();
  await project.getByRole("button", { name: "Import project archive" }).click();
  const importDialog = page.getByRole("dialog", { name: "Import a project archive" });
  await importDialog.getByLabel("Archive file").fill("exports/restored-book.coauthorarchive");
  await importDialog.getByRole("button", { name: "Check archive" }).click();
  await expect(importDialog.getByText("restored book")).toBeVisible();
  await importDialog.getByRole("button", { name: "Import archive" }).click();
  await expect(importDialog).toBeHidden();
  await page.getByRole("button", { name: "Project desk" }).click();
  await expect(page.getByRole("dialog", { name: "restored book" })).toBeVisible();
});

test("creates a chapter and splits the active chapter from Go to with pending edits saved first", async ({
  page,
}) => {
  await openDemo(page);
  await page.keyboard.press("Control+k");
  const palette = page.getByRole("dialog", { name: "Go to" });
  const input = palette.getByRole("combobox", { name: "Find a destination" });
  await input.fill("New chapter");
  await expect(palette.getByRole("option", { name: /New chapter/i })).toBeVisible();
  await input.press("Enter");
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("Chapter Four");

  await page
    .locator("aside")
    .getByRole("button", { name: /^The Salt Road \d+$/ })
    .click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  const editor = page.locator(".tiptap");
  await editor.click();
  await editor.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("A line to keep with the split.");

  await page.keyboard.press("Control+k");
  await palette.getByRole("combobox", { name: "Find a destination" }).fill("Split current chapter");
  await expect(palette.getByRole("option", { name: /Split current chapter/i })).toBeVisible();
  await palette.getByRole("combobox", { name: "Find a destination" }).press("Enter");
  const split = page.getByRole("dialog", { name: "Split chapter" });
  await expect(split).toBeVisible();
  await expect(split.getByLabel("Chapter").locator("option:checked")).toHaveText("The Salt Road");
  await expect(split.getByLabel("Split before block")).toContainText(
    "A line to keep with the split.",
  );
  await split.getByLabel("New chapter title").fill("Split Harbour");
  await split.getByRole("button", { name: "Split chapter" }).click();
  await expect(split.getByRole("status")).toContainText(/Created “Split Harbour”/);
  await split.getByRole("button", { name: "Close", exact: true }).click();
  await expect(split).toBeHidden();

  await expect(page.locator(".tiptap")).not.toContainText("A line to keep with the split.");
  await page
    .locator("aside")
    .getByRole("button", { name: /^Split Harbour \d+$/ })
    .click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("Split Harbour");
  await expect(page.locator(".tiptap")).toContainText("A line to keep with the split.");
});

test("splits a chapter, renames, duplicates, and archives from the lifecycle actions", async ({
  page,
}) => {
  await openDemo(page);
  await page.getByRole("button", { name: "Project desk" }).click();
  const project = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await expect(project).toBeVisible();
  await project.getByRole("tab", { name: "Overview" }).click();

  await project.getByRole("button", { name: "Split chapter…" }).click();
  const split = page.getByRole("dialog", { name: "Split chapter" });
  await expect(split).toBeVisible();
  await expect(split.getByLabel("New chapter title")).toHaveValue("The Salt Road continued");
  await split.getByLabel("New chapter title").fill("The Inland Road");
  await split.getByRole("button", { name: "Split chapter" }).click();
  await expect(split.getByRole("status")).toContainText(/Created “The Inland Road”/);
  await split.getByRole("button", { name: "Close", exact: true }).click();

  await project.getByRole("button", { name: "Rename", exact: true }).click();
  const rename = page.getByRole("dialog", { name: "Rename project" });
  await rename.getByLabel("Project name").fill("Renamed Cartographer");
  await rename.getByRole("button", { name: "Rename project" }).click();
  const renamedProject = page.getByRole("dialog", { name: "Renamed Cartographer" });
  await expect(renamedProject.getByText(/Project renamed/i)).toBeVisible();

  await renamedProject.getByRole("button", { name: "Duplicate", exact: true }).click();
  const duplicate = page.getByRole("dialog", { name: "Duplicate project" });
  await duplicate.getByLabel("New project name").fill("Renamed Cartographer Copy");
  await duplicate.getByRole("button", { name: "Create copy" }).click();
  await expect(renamedProject.getByText(/Created a copy at/i)).toBeVisible();

  await renamedProject.getByRole("button", { name: "Archive", exact: true }).click();
  const archive = page.getByRole("dialog", { name: "Archive project" });
  await archive.getByRole("button", { name: "Archive project" }).click();
  await expect(renamedProject.getByText(/Project archived/i)).toBeVisible();
});
