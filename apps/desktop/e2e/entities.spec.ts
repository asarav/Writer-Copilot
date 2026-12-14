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
) {
  await drawer.getByRole("button", { name: "New entity" }).click();
  const dialog = page.getByRole("dialog", { name: /Name a new entity/i });
  await dialog.getByLabel("Name").fill(name);
  await dialog.getByRole("button", { name: "Add entity" }).click();
  await expect(drawer.getByRole("heading", { name })).toBeVisible();
}

async function addFact(
  page: import("@playwright/test").Page,
  drawer: import("@playwright/test").Locator,
  predicate: string,
  value: string,
) {
  await drawer.getByRole("button", { name: "Add fact" }).click();
  const dialog = page.getByRole("dialog", { name: "Add a fact." });
  await dialog.getByLabel("Predicate").fill(predicate);
  await dialog.getByLabel("Object value").fill(value);
  await dialog.getByRole("button", { name: "Add fact" }).click();
}

test("records two entities with the same name and reviews an evidence-backed fact", async ({
  page,
}) => {
  const drawer = await openDemo(page);

  await createEntity(page, drawer, "Mara");
  await createEntity(page, drawer, "Mara");

  await drawer.getByRole("button", { name: /Mara/ }).first().click();
  await drawer.getByLabel("Add alias").fill("The Cartographer's Daughter");
  await drawer.getByRole("button", { name: "Add", exact: true }).click();
  await expect(drawer.getByText("The Cartographer's Daughter")).toBeVisible();

  await drawer.getByRole("button", { name: /Mara/ }).nth(1).click();
  await drawer.getByLabel("Add alias").fill("The Cartographer's Daughter");
  await drawer.getByRole("button", { name: "Add", exact: true }).click();

  await drawer.getByRole("button", { name: /Mara/ }).first().click();
  await expect(drawer.getByText(/Also used by Mara/i).first()).toBeVisible();

  await addFact(page, drawer, "carries", "a knife");

  await expect(drawer.getByText("Unreviewed")).toBeVisible();
  await drawer.getByRole("button", { name: "Confirm" }).click();
  await expect(drawer.getByText("Confirmed", { exact: true })).toBeVisible();

  await drawer.getByRole("button", { name: "Attach" }).click();
  const evidenceDialog = page.getByRole("dialog", { name: "Attach evidence." });
  await evidenceDialog.getByRole("button", { name: "Attach evidence" }).click();
  await expect(drawer.getByText(/The tide went out at dawn/)).toBeVisible();

  await drawer.getByRole("button", { name: /Open source for The Salt Road/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await expect(page.getByLabel("Find in manuscript")).toHaveValue(
    "The tide went out at dawn and did not come back.",
  );
});

test("shows a stale evidence anchor after the chapter changes", async ({ page }) => {
  const drawer = await openDemo(page);
  await createEntity(page, drawer, "Mara");
  await addFact(page, drawer, "carries", "a knife");
  await expect(drawer.getByText("Unreviewed")).toBeVisible();

  await drawer.getByRole("button", { name: "Attach" }).click();
  const evidenceDialog = page.getByRole("dialog", { name: "Attach evidence." });
  await evidenceDialog.getByRole("button", { name: "Attach evidence" }).click();
  await expect(drawer.getByText(/The tide went out at dawn/)).toBeVisible();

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
  await expect(
    reopened.getByRole("button", { name: /Open source for The Salt Road/i }),
  ).toHaveCount(0);
});
