import { expect, openDemo, test } from "./support/fixtures";

test("finds and replaces text in the open chapter", async ({ page }) => {
  await openDemo(page);

  await page.keyboard.press("Control+f");
  const find = page.getByLabel("Find in manuscript");
  await expect(find).toBeVisible();
  await find.fill("tide");

  await expect(page.getByRole("search").getByText("1 of 1")).toBeVisible();
  await page.getByLabel("Replace with").fill("surf");
  await page.getByRole("button", { name: "Replace", exact: true }).click();

  await expect(page.locator(".tiptap")).toContainText("surf");
  await expect(page.locator(".tiptap")).not.toContainText("tide");
});

test("returns focus to the search trigger after Escape", async ({ page }) => {
  await openDemo(page);
  const trigger = page.getByRole("button", { name: "Search manuscript" }).first();
  await trigger.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("searches committed text and opens the exact matching passage", async ({ page }) => {
  await openDemo(page);

  await page.getByRole("button", { name: "Search manuscript" }).first().click();
  const search = page.getByRole("dialog");
  await expect(search.getByRole("heading", { name: /search the manuscript/i })).toBeVisible();
  await search.getByLabel("Search manuscript").fill("harbour");
  await expect(search.getByText(/1 result/)).toBeVisible();

  const result = search.getByRole("button", { name: /open a map of small lies/i });
  await expect(result).toBeVisible();
  await result.click();

  await expect(search).toBeHidden();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue(
    "A Map of Small Lies",
  );
  await expect
    .poll(() => page.evaluate(() => window.getSelection()?.toString() ?? ""))
    .toBe("harbour");

  const toast = page.locator("[data-sonner-toast]").filter({ hasText: "Source opened." });
  await expect(toast).toBeVisible();
  await toast.getByRole("button", { name: "Back to search" }).click();
  await expect(search).toBeVisible();
  await expect(search.getByLabel("Search manuscript")).toHaveValue("harbour");
});

test("archives a chapter and restores it from the archived list", async ({ page }) => {
  await openDemo(page);

  await page.getByRole("button", { name: "Archive The Salt Road" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(/Set “The Salt Road” aside\?/)).toBeVisible();
  await dialog.getByRole("button", { name: "Archive chapter" }).click();

  await expect(page.getByRole("button", { name: "Archived (1)" })).toBeVisible();
  await page.getByRole("button", { name: "Archived (1)" }).click();
  await page.getByRole("button", { name: "Restore The Salt Road" }).click();

  await expect(
    page
      .getByRole("navigation", { name: "Manuscript" })
      .getByRole("button")
      .filter({ hasText: "The Salt Road" })
      .first(),
  ).toBeVisible();
});

test("imports a sample chapter and exports the project", async ({ page }) => {
  await openDemo(page);

  await page.getByRole("button", { name: "Import manuscript file" }).click();
  const importDialog = page.getByRole("dialog");
  await importDialog.getByRole("button", { name: "Use sample file" }).click();
  await expect(importDialog.getByText(/sample-markdown|sample-manuscript/i)).toBeVisible();
  await importDialog.getByRole("button", { name: "Import chapter" }).click();

  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue(
    "sample manuscript",
  );

  await page.getByRole("button", { name: "Export project" }).click();
  const exportDialog = page.getByRole("dialog");
  await exportDialog.getByRole("button", { name: "Export project" }).click();
  await expect(exportDialog.getByText(/exports\/.*\.md/)).toBeVisible();
});
