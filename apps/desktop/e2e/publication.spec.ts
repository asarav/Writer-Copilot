import { expect, openDemo, openProjectDialog, test } from "./support/fixtures";

test("sets publication metadata, runs preflight, and exports PDF and EPUB editions", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const projectDialog = await openProjectDialog(page);
  await projectDialog.getByRole("button", { name: "Open Publication studio…" }).click();
  const dialog = page.getByRole("dialog", { name: "Prepare a readable edition." });
  await expect(dialog).toBeVisible();

  const title = dialog.getByLabel("Book title");
  await expect(title).toHaveValue("The Cartographer's Daughter");
  await expect(dialog.getByText(/3 chapters · .* words · about \d+ pages/)).toBeVisible();
  await expect(
    dialog.getByText("Add an author name for the PDF title page and EPUB metadata."),
  ).toBeVisible();
  await expect(dialog.getByText(/Trade \(6 × 9 in\); 11 pt body; 150% line spacing/)).toBeVisible();

  await dialog.getByLabel("Language").fill("english");
  await dialog.getByLabel("Author", { exact: true }).fill("Mara Vale");
  await dialog.getByRole("button", { name: "Save settings" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Use a language code such as en or en-GB.");
  await expect(dialog.getByRole("button", { name: "Export PDF" })).toBeEnabled();
  await expect(dialog.getByRole("status")).toHaveCount(0);

  await dialog.getByLabel("Language").fill("en-GB");
  await dialog.getByLabel("Publisher").fill("Harbour Press");
  await dialog.getByLabel("Rights notice").fill("© 2027 Mara Vale");
  await dialog.getByLabel("Trim size").selectOption("a5");
  await dialog.getByLabel("Body text").selectOption("12");
  await dialog.getByLabel("Line spacing").selectOption("160");
  await expect(dialog.getByRole("checkbox", { name: "Include table of contents" })).toBeChecked();
  await dialog.getByLabel("Dedication").fill("For the harbour keepers.");
  await dialog.getByLabel("Acknowledgments").fill("Thanks to the lighthouse crew.");
  await dialog.getByLabel("About the author").fill("Mara Vale writes by the sea.");
  await dialog.getByRole("button", { name: "Save settings" }).click();
  await expect(dialog.getByRole("status")).toHaveText("Settings saved.");
  await expect(dialog.getByText("Author name is set.")).toBeVisible();
  await expect(
    dialog.getByText(/A5 \(148 × 210 mm\); 12 pt body; 160% line spacing/),
  ).toBeVisible();
  await expect(
    dialog.getByText(
      "Table of contents will list 3 committed chapters in reading order. Included: dedication, acknowledgments, about the author.",
    ),
  ).toBeVisible();

  await dialog.getByRole("button", { name: "Export PDF" }).click();
  await expect(dialog.getByText("Export ready")).toBeVisible();
  const exportCard = dialog.getByText("Export ready").locator("..");
  await expect(exportCard).toContainText(/exports\/.*\.pdf/);
  await expect(exportCard).toContainText("3 chapters · 155 words");

  await dialog.getByRole("button", { name: "Export EPUB" }).click();
  await expect(exportCard).toContainText(/exports\/.*\.epub/);

  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(projectDialog).toBeVisible();
});

test("shows PDF setup in the header Export dialog and opens Publication studio from there", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openDemo(page);
  await page.getByRole("button", { name: "Export project" }).click();
  const exportDialog = page.getByRole("dialog", { name: "Export the committed manuscript." });
  await expect(exportDialog).toBeVisible();
  await exportDialog.getByRole("radio", { name: /PDF/ }).check();
  await expect(exportDialog.getByText("Publication setup")).toBeVisible();
  await expect(exportDialog.getByText("No author set", { exact: false })).toBeVisible();
  await expect(
    exportDialog.getByText(
      /Add an author name in Publication studio for the PDF title page and EPUB metadata\./,
    ),
  ).toBeVisible();

  await page.setViewportSize({ width: 760, height: 800 });
  const box = await exportDialog.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(760);
  expect(box!.y + box!.height).toBeLessThanOrEqual(800);
  const markdownBox = await exportDialog.getByRole("radio", { name: /^Markdown/ }).boundingBox();
  const plainTextBox = await exportDialog.getByRole("radio", { name: /^Plain text/ }).boundingBox();
  const docxBox = await exportDialog.getByRole("radio", { name: /^DOCX/ }).boundingBox();
  expect(markdownBox).not.toBeNull();
  expect(plainTextBox).not.toBeNull();
  expect(docxBox).not.toBeNull();
  expect(Math.abs(markdownBox!.y - plainTextBox!.y)).toBeLessThanOrEqual(1);
  expect(docxBox!.y).toBeGreaterThan(markdownBox!.y + 1);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1),
  ).toBe(false);

  await exportDialog.getByRole("button", { name: "Publication studio…" }).click();
  await expect(exportDialog).toBeHidden();
  const studio = page.getByRole("dialog", { name: "Prepare a readable edition." });
  await expect(studio).toBeVisible();
  await expect(studio.getByLabel("Book title")).toHaveValue("The Cartographer's Daughter");
});

test("keeps Publication studio footer actions visible at 760 × 800", async ({ page }) => {
  await page.setViewportSize({ width: 760, height: 800 });
  const projectDialog = await openProjectDialog(page);
  await projectDialog.getByRole("button", { name: "Open Publication studio…" }).click();
  const dialog = page.getByRole("dialog", { name: "Prepare a readable edition." });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/3 chapters · .* words · about \d+ page/)).toBeVisible();
  const box = await dialog.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(760);
  expect(box!.y + box!.height).toBeLessThanOrEqual(800);
  for (const name of ["Close", "Save settings", "Export EPUB", "Export PDF"]) {
    const button = dialog.getByRole("button", { name, exact: true });
    await expect(button).toBeVisible();
    const buttonBox = await button.boundingBox();
    expect(buttonBox).not.toBeNull();
    expect(buttonBox!.x).toBeGreaterThanOrEqual(0);
    expect(buttonBox!.x + buttonBox!.width).toBeLessThanOrEqual(760);
    expect(buttonBox!.y + buttonBox!.height).toBeLessThanOrEqual(800);
  }
});
