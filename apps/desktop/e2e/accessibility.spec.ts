import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!window.sessionStorage.getItem("writer-copilot.e2e")) {
      window.localStorage.clear();
      window.sessionStorage.setItem("writer-copilot.e2e", "1");
    }
  });
});

test("the project home has no automatically detectable accessibility violations", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Write the thing/i })).toBeVisible();

  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();

  expect(results.violations).toEqual([]);
});

test("the writing workspace has no automatically detectable accessibility violations", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);

  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();

  expect(results.violations).toEqual([]);
});

test("the search dialog has no automatically detectable accessibility violations", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await page.getByRole("button", { name: "Search manuscript" }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();

  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();

  expect(results.violations).toEqual([]);
});

test("the entity drawer and create dialog have no detectable accessibility violations", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await page.getByRole("button", { name: "Open story entities" }).click();
  const drawer = page.getByRole("dialog", { name: "Entities" });
  await expect(drawer).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);

  const drawerResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(drawerResults.violations).toEqual([]);

  await drawer.getByRole("button", { name: "New entity" }).click();
  await expect(page.getByRole("dialog", { name: /Name a new entity/i })).toBeVisible();
  const dialogResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(dialogResults.violations).toEqual([]);
});

test("the supersede confirmation has no detectable accessibility violations", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await page.getByRole("button", { name: "Open story entities" }).click();
  const drawer = page.getByRole("dialog", { name: "Entities" });

  await drawer.getByRole("button", { name: "New entity" }).click();
  const entityDialog = page.getByRole("dialog", { name: /Name a new entity/i });
  await entityDialog.getByLabel("Name").fill("Mara");
  await entityDialog.getByRole("button", { name: "Add entity" }).click();
  await expect(drawer.getByRole("heading", { name: "Mara" })).toBeVisible();

  await drawer.getByRole("button", { name: "Add fact" }).click();
  const factDialog = page.getByRole("dialog", { name: "Add a fact." });
  await factDialog.getByLabel("Predicate").fill("carries");
  await factDialog.getByLabel("Object value").fill("a knife");
  await factDialog.getByRole("button", { name: "Add fact" }).click();
  await expect(drawer.getByText("Unreviewed")).toBeVisible();

  await drawer.getByRole("button", { name: "Supersede" }).click();
  const confirmation = page.getByRole("dialog", { name: "Supersede this fact?" });
  await expect(confirmation).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);

  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(results.violations).toEqual([]);
});

test("the import dialog has no automatically detectable accessibility violations", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await page.getByRole("button", { name: "Import manuscript file" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();

  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();

  expect(results.violations).toEqual([]);
});

test("the history drawer has no automatically detectable accessibility violations", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await page.getByRole("button", { name: /open history and snapshots/i }).click();
  await expect(page.getByRole("dialog")).toBeVisible();

  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();

  expect(results.violations).toEqual([]);
});
