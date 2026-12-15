import { createEntity, expect, openDemo, test } from "./support/fixtures";

test("creates a scene and event, links story records, and marks event evidence stale", async ({
  page,
}) => {
  await openDemo(page);

  await page.getByRole("button", { name: "Open story entities" }).click();
  const entities = page.getByRole("dialog", { name: "Entities" });
  await createEntity(page, entities, "Mara", { kind: "character" });
  await createEntity(page, entities, "The harbour", { kind: "location" });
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
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);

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
