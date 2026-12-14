import { expect, test as base, type Locator, type Page } from "@playwright/test";

/**
 * Shared browser test setup. Each test gets a clean mock store once, even when
 * it reloads or navigates, so seeded demo state stays deterministic.
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.addInitScript(() => {
      if (!window.sessionStorage.getItem("writer-copilot.e2e")) {
        window.localStorage.clear();
        window.sessionStorage.setItem("writer-copilot.e2e", "1");
      }
    });
    await use(page);
  },
});

export { expect };
export type { Locator, Page };

export async function openDemo(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
}

export async function openEntities(page: Page): Promise<Locator> {
  await openDemo(page);
  await page.getByRole("button", { name: "Open story entities" }).click();
  const drawer = page.getByRole("dialog", { name: "Entities" });
  await expect(drawer).toBeVisible();
  return drawer;
}

export async function openProjectDialog(page: Page): Promise<Locator> {
  await openDemo(page);
  await page.getByRole("button", { name: "Project health and settings" }).click();
  const dialog = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await expect(dialog).toBeVisible();
  return dialog;
}

export async function createEntity(
  page: Page,
  drawer: Locator,
  name: string,
  options: { kind?: string; description?: string } = {},
): Promise<void> {
  await drawer.getByRole("button", { name: "New entity" }).click();
  const dialog = page.getByRole("dialog", { name: /Name a new entity/i });
  await dialog.getByLabel("Name").fill(name);
  if (options.kind) {
    await dialog.getByLabel("Kind").selectOption(options.kind);
  }
  if (options.description) {
    await dialog.getByLabel("Description").fill(options.description);
  }
  await dialog.getByRole("button", { name: "Add entity" }).click();
  await expect(drawer.getByRole("heading", { name })).toBeVisible();
}
