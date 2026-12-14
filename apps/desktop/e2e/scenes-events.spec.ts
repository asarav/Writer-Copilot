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
}

async function createEntity(
  page: import("@playwright/test").Page,
  drawer: import("@playwright/test").Locator,
  name: string,
  kind: "character" | "location",
) {
  await drawer.getByRole("button", { name: "New entity" }).click();
  const dialog = page.getByRole("dialog", { name: /Name a new entity/i });
  await dialog.getByLabel("Name").fill(name);
  await dialog.getByLabel("Kind").selectOption(kind);
  await dialog.getByRole("button", { name: "Add entity" }).click();
  await expect(drawer.getByRole("heading", { name })).toBeVisible();
}

test("creates a scene and event, links story records, and marks event evidence stale", async ({
  page,
}) => {
  await openDemo(page);

  await page.getByRole("button", { name: "Open story entities" }).click();
  const entities = page.getByRole("dialog", { name: "Entities" });
  await createEntity(page, entities, "Mara", "character");
  await createEntity(page, entities, "The harbour", "location");
  await entities.getByRole("button", { name: "Close dialog" }).click();

  await page.getByRole("button", { name: "Open scenes and events" }).click();
  const drawer = page.getByRole("dialog", { name: /Scenes & events/i });

  await drawer.getByRole("button", { name: "New scene" }).click();
  const sceneDialog = page.getByRole("dialog", { name: "Mark a new scene." });
  await sceneDialog.getByLabel("Title").fill("The harbour at dusk");
  await sceneDialog.getByLabel("Location").selectOption({ label: "The harbour" });
  await sceneDialog.getByRole("button", { name: "Add scene" }).click();
  await expect(drawer.getByRole("heading", { name: "The harbour at dusk" })).toBeVisible();

  await drawer.getByRole("tab", { name: "Events" }).click();
  await drawer.getByRole("button", { name: "New event" }).click();
  const eventDialog = page.getByRole("dialog", { name: "Enter a new event." });
  await eventDialog.getByLabel("Title").fill("The lamp is lit");
  await eventDialog.getByLabel("Time label").fill("Dusk");
  await eventDialog.getByRole("checkbox", { name: "The harbour at dusk" }).check();
  await eventDialog.getByRole("checkbox", { name: "Mara" }).check();
  await eventDialog.getByRole("button", { name: "Add event" }).click();
  await expect(drawer.getByRole("heading", { name: "The lamp is lit" })).toBeVisible();
  await expect(drawer.getByText("Mara")).toBeVisible();

  await drawer.getByRole("button", { name: "Attach" }).click();
  const evidenceDialog = page.getByRole("dialog", { name: "Attach evidence." });
  await evidenceDialog.getByRole("button", { name: "Attach evidence" }).click();
  await expect(drawer.getByText(/The tide went out at dawn/)).toBeVisible();

  await drawer.getByRole("tab", { name: "Scenes" }).click();
  await drawer.getByRole("button", { name: /The harbour at dusk/ }).click();
  await drawer.getByRole("button", { name: "Supersede" }).click();
  const confirmation = page.getByRole("dialog", { name: "Supersede this scene?" });
  await confirmation.getByRole("button", { name: "Supersede" }).click();
  await expect(drawer.getByText("Superseded scenes are read-only.")).toBeVisible();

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

  await page.getByRole("button", { name: "Open scenes and events" }).click();
  const reopened = page.getByRole("dialog", { name: /Scenes & events/i });
  await reopened.getByRole("tab", { name: "Events" }).click();
  await reopened.getByRole("button", { name: /The lamp is lit/ }).click();
  await expect(reopened.getByText(/Stale anchor/)).toBeVisible();
  await expect(reopened.getByText(/The quoted passage stays here/)).toBeVisible();
});
