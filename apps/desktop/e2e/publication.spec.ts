import { expect, openProjectDialog, test } from "./support/fixtures";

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
  await dialog.getByLabel("Author").fill("Mara Vale");
  await dialog.getByRole("button", { name: "Save settings" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Use a language code such as en or en-GB.");
  await expect(dialog.getByRole("button", { name: "Export PDF" })).toBeEnabled();

  await dialog.getByLabel("Language").fill("en-GB");
  await dialog.getByLabel("Publisher").fill("Harbour Press");
  await dialog.getByLabel("Rights notice").fill("© 2027 Mara Vale");
  await dialog.getByLabel("Trim size").selectOption("a5");
  await dialog.getByLabel("Body text").selectOption("12");
  await dialog.getByLabel("Line spacing").selectOption("160");
  await dialog.getByRole("button", { name: "Save settings" }).click();
  await expect(dialog.getByText("Author name is set.")).toBeVisible();
  await expect(
    dialog.getByText(/A5 \(148 × 210 mm\); 12 pt body; 160% line spacing/),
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
