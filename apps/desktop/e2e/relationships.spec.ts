import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!window.sessionStorage.getItem("writer-copilot.e2e")) {
      window.localStorage.clear();
      window.sessionStorage.setItem("writer-copilot.e2e", "1");
    }
  });
});

async function openDemo(page: import("@playwright/test").Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await page.getByRole("button", { name: "Open story entities" }).click();
  return page.getByRole("dialog", { name: "Entities" });
}

async function createEntity(
  page: import("@playwright/test").Page,
  drawer: import("@playwright/test").Locator,
  name: string,
  description: string,
) {
  await drawer.getByRole("button", { name: "New entity" }).click();
  const dialog = page.getByRole("dialog", { name: /Name a new entity/i });
  await dialog.getByLabel("Name").fill(name);
  await dialog.getByLabel("Description").fill(description);
  await dialog.getByRole("button", { name: "Add entity" }).click();
  await expect(drawer.getByRole("heading", { name })).toBeVisible();
}

async function createRelationship(
  page: import("@playwright/test").Page,
  drawer: import("@playwright/test").Locator,
  targetName = "Mara",
) {
  await drawer.getByRole("button", { name: "Add relationship" }).click();
  const dialog = page.getByRole("dialog", { name: "Add a relationship." });
  const target = dialog.getByLabel("Other entity");
  await expect(target.locator("option").nth(1)).toContainText(targetName);
  await dialog.getByLabel("Kind").fill("rival");
  await dialog.getByLabel("Label", { exact: true }).fill("rival of");
  await dialog.getByRole("button", { name: "Add relationship" }).click();
  await expect(drawer.getByText("rival of", { exact: true })).toBeVisible();
}

test("links two same-name entities, attaches evidence, and supersedes the link", async ({
  page,
}) => {
  const drawer = await openDemo(page);
  await createEntity(page, drawer, "Mara", "Returns home.");
  await createEntity(page, drawer, "Mara", "A different Mara.");

  await drawer.getByRole("button", { name: /^Mara/ }).first().click();
  await createRelationship(page, drawer);

  const card = drawer.locator("li").filter({ hasText: "rival of" });
  await card.getByRole("button", { name: "Attach" }).click();
  const evidenceDialog = page.getByRole("dialog", { name: "Attach evidence." });
  await expect(evidenceDialog.getByText(/this relationship/)).toBeVisible();
  await evidenceDialog.getByRole("button", { name: "Attach evidence" }).click();
  await expect(card.getByText(/Evidence · 1/)).toBeVisible();

  await card.getByRole("button", { name: "Confirm" }).click();
  await expect(card.getByText("Confirmed", { exact: true })).toBeVisible();

  await card.getByRole("button", { name: "Supersede" }).click();
  const confirmation = page.getByRole("dialog", { name: "Supersede this relationship?" });
  await confirmation.getByRole("button", { name: "Supersede relationship" }).click();
  await expect(card.getByText("Superseded", { exact: true })).toBeVisible();
  await expect(card.getByRole("button", { name: "Edit" })).toBeDisabled();
  await expect(card.getByRole("button", { name: "Confirm" })).toBeDisabled();
  await expect(card.getByRole("button", { name: "Supersede" })).toBeDisabled();
});

test("shows a stale relationship anchor after the chapter changes", async ({ page }) => {
  const drawer = await openDemo(page);
  await createEntity(page, drawer, "Mara", "Returns home.");
  await createEntity(page, drawer, "Hall", "The cliff hall.");
  await drawer.getByRole("button", { name: /^Mara/ }).first().click();
  await createRelationship(page, drawer, "Hall");

  const card = drawer.locator("li").filter({ hasText: "rival of" });
  await card.getByRole("button", { name: "Attach" }).click();
  const evidenceDialog = page.getByRole("dialog", { name: "Attach evidence." });
  await evidenceDialog.getByRole("button", { name: "Attach evidence" }).click();
  await expect(card.getByText(/The tide went out at dawn/)).toBeVisible();

  await drawer.getByRole("button", { name: "Close dialog" }).click();
  const editor = page.locator(".tiptap");
  await editor.click();
  await editor.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("The lighthouse keeper was waiting.");
  await expect(page.getByRole("status")).toContainText(/Draft saved/, { timeout: 10_000 });
  await page.keyboard.press("Control+s");
  await expect(page.getByRole("status")).toContainText(/Revision 2 committed/, {
    timeout: 10_000,
  });

  await page.getByRole("button", { name: "Open story entities" }).click();
  const reopened = page.getByRole("dialog", { name: "Entities" });
  await expect(reopened.getByText(/Stale anchor/)).toBeVisible();
  await expect(reopened.getByText(/The quoted passage stays here/)).toBeVisible();
});
