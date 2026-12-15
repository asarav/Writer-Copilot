import { createEntity, expect, type Locator, type Page } from "./fixtures";

export async function openContinuity(page: Page): Promise<Locator> {
  await page.getByRole("button", { name: "Project health and settings" }).click();
  const dialog = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("tab", { name: "Continuity" }).click();
  await expect(dialog.getByRole("heading", { name: "Continuity analysis" })).toBeVisible();
  return dialog;
}

export async function seedContinuityFixtures(
  page: Page,
  options: { doubleBooking?: boolean } = {},
): Promise<void> {
  await page.getByRole("button", { name: "Open story entities" }).click();
  const drawer = page.getByRole("dialog", { name: "Entities" });
  await expect(drawer).toBeVisible();
  await createEntity(page, drawer, "Mara", { kind: "character" });
  await createEntity(page, drawer, "Harbour", { kind: "location" });
  await createEntity(page, drawer, "Cliff", { kind: "location" });
  await drawer.getByRole("button", { name: /^Mara/ }).first().click();
  await expect(drawer.getByRole("heading", { name: "Mara" })).toBeVisible();

  const facts = [
    { value: "Harbour Queen", from: "2024-01-01", to: "2024-06-30", blockIndex: 0 },
    { value: "Cliff Keeper", from: "2024-06-01", to: "2024-12-31", blockIndex: 1 },
  ];
  for (const fact of facts) {
    await drawer.getByRole("button", { name: "Add fact" }).click();
    const dialog = page.getByRole("dialog", { name: "Add a fact." });
    await dialog.getByLabel("Predicate").fill("title");
    await dialog.getByLabel("Object value").fill(fact.value);
    await dialog.getByLabel("Valid from").fill(fact.from);
    await dialog.getByLabel("Valid to").fill(fact.to);
    await dialog.getByRole("button", { name: "Add fact" }).click();
    const card = drawer.locator("li").filter({ hasText: fact.value });
    await expect(card).toBeVisible();
    await card.getByRole("button", { name: "Confirm" }).click();
    await expect(card.getByText("Confirmed", { exact: true })).toBeVisible();
    await card.getByRole("button", { name: "Attach", exact: true }).click();
    const evidence = page.getByRole("dialog", { name: "Attach evidence." });
    await evidence.getByLabel("Committed block").selectOption({ index: fact.blockIndex });
    await evidence.getByRole("button", { name: "Attach evidence" }).click();
    await expect(evidence).toHaveCount(0);
    await expect(card.getByText(/Evidence · 1/)).toBeVisible();
  }
  await drawer.getByRole("button", { name: "Close dialog" }).click();
  await expect(drawer).not.toBeVisible();

  if (options.doubleBooking === false) return;

  await page.getByRole("button", { name: "Open scenes and events" }).click();
  const scenes = page.getByRole("dialog", { name: /Scenes & events/i });
  await expect(scenes).toBeVisible();
  await scenes.getByRole("tab", { name: "Events" }).click();
  const events = [
    { title: "Market day", location: "Harbour", from: "2024-03-01", to: "2024-03-10" },
    { title: "Tide watch", location: "Cliff", from: "2024-03-05", to: "2024-03-20" },
  ];
  for (const event of events) {
    await scenes.getByRole("button", { name: "New event" }).click();
    const dialog = page.getByRole("dialog", { name: "Enter a new event." });
    await dialog.getByLabel("Title").fill(event.title);
    await dialog.getByLabel("Valid from").fill(event.from);
    await dialog.getByLabel("Valid to").fill(event.to);
    await dialog.getByLabel("Location").selectOption({ label: event.location });
    await dialog.getByRole("checkbox", { name: "Mara" }).check();
    await dialog.getByRole("button", { name: "Add event" }).click();
    await expect(dialog).toHaveCount(0);
    await scenes.getByRole("button", { name: new RegExp(event.title) }).click();
    await expect(scenes.getByRole("heading", { name: event.title })).toBeVisible();
    await scenes.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(scenes.getByText("Confirmed", { exact: true }).first()).toBeVisible();
  }
  await scenes.getByRole("button", { name: "Close dialog" }).click();
  await expect(scenes).not.toBeVisible();
}
