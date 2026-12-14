import { createEntity, expect, openDemo, test } from "./support/fixtures";

test("writes location and organization profiles and marks evidence stale", async ({ page }) => {
  await openDemo(page);

  await page.getByRole("button", { name: "Open story entities" }).click();
  const entities = page.getByRole("dialog", { name: "Entities" });
  await createEntity(page, entities, "The coast", { kind: "location" });
  await createEntity(page, entities, "The harbour", { kind: "location" });
  await createEntity(page, entities, "The guild", { kind: "organization" });

  const list = entities.getByRole("complementary", { name: "Entity list" });
  await list.getByRole("button", { name: /^The guild/ }).click();
  const guildRecord = entities.getByRole("region", { name: "World profile" });
  await guildRecord.getByRole("button", { name: "Create profile" }).click();
  const guildDialog = page.getByRole("dialog", { name: "Write a world profile." });
  await guildDialog.getByLabel("Seat").selectOption({ label: "The harbour" });
  await guildDialog.getByLabel("Summary").fill("The guild keeps the coast road.");
  await guildDialog.getByLabel("Founded label").fill("Year 12");
  await guildDialog.getByRole("button", { name: "Create profile" }).click();
  await expect(guildRecord.getByText(/seat The harbour/)).toBeVisible();
  await expect(guildRecord.getByText(/Founded Year 12/)).toBeVisible();

  await list.getByRole("button", { name: /^The harbour/ }).click();
  const locationRecord = entities.getByRole("region", { name: "World profile" });
  await locationRecord.getByRole("button", { name: "Create profile" }).click();
  const locationDialog = page.getByRole("dialog", { name: "Write a world profile." });
  await locationDialog.getByLabel("Parent location").selectOption({ label: "The coast" });
  await locationDialog.getByLabel("Summary").fill("A working harbour.");
  await locationDialog.getByLabel("Details").fill("It floods in winter.");
  await locationDialog.getByRole("button", { name: "Create profile" }).click();
  await expect(locationRecord.getByText(/within The coast/)).toBeVisible();
  await expect(locationRecord.getByText("It floods in winter.")).toBeVisible();

  await locationRecord.getByRole("button", { name: "Attach" }).click();
  const evidenceDialog = page.getByRole("dialog", { name: "Attach evidence." });
  await evidenceDialog.getByRole("button", { name: "Attach evidence" }).click();
  await expect(locationRecord.getByText(/The tide went out at dawn/)).toBeVisible();

  await locationRecord.getByRole("button", { name: "Edit" }).click();
  const editDialog = page.getByRole("dialog", { name: "Edit world profile." });
  await editDialog.getByLabel("Summary").fill("The harbour at dusk.");
  await editDialog.getByRole("button", { name: "Save profile" }).click();
  await expect(locationRecord.getByText("The harbour at dusk.")).toBeVisible();

  await locationRecord.getByRole("button", { name: "Confirm" }).click();
  await expect(locationRecord.getByText("Confirmed", { exact: true })).toBeVisible();

  await entities.getByRole("button", { name: "Close dialog" }).click();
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
  const reopenedList = reopened.getByRole("complementary", { name: "Entity list" });
  await reopenedList.getByRole("button", { name: /^The harbour/ }).click();
  const staleRecord = reopened.getByRole("region", { name: "World profile" });
  await expect(staleRecord.getByText(/Stale anchor/)).toBeVisible();
  await expect(staleRecord.getByText(/The quoted passage stays here/)).toBeVisible();

  await staleRecord.getByRole("button", { name: "Archive" }).click();
  const archiveDialog = page.getByRole("dialog", { name: "Archive this world profile?" });
  await expect(archiveDialog).toBeVisible();
  await archiveDialog.getByRole("button", { name: "Archive profile" }).click();
  await expect(staleRecord.getByText(/No world profile yet/)).toBeVisible();
});
