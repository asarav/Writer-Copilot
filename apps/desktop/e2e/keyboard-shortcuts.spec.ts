import { expect, openDemo, test } from "./support/fixtures";

test("shows keyboard shortcuts and filters entity, scene, and event lists", async ({ page }) => {
  const pageErrors: string[] = [];
  const externalRequests: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") pageErrors.push(message.text());
  });
  page.on("request", (request) => {
    const url = request.url();
    if (!url.startsWith("http://localhost:1420") && !url.startsWith("data:")) {
      externalRequests.push(url);
    }
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await openDemo(page);

  const shortcutButton = page.getByRole("button", { name: "Keyboard shortcuts" });
  await expect(shortcutButton).toBeVisible();
  await shortcutButton.click();
  const shortcuts = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(shortcuts).toBeVisible();
  await expect(shortcuts.getByText("Commit a revision of the open chapter")).toBeVisible();
  await expect(
    shortcuts.getByText("Filter the entity, scene, event, visual, or story map list"),
  ).toBeVisible();
  await expect(
    shortcuts.getByText("Move through lists, story graph nodes, and Project tabs"),
  ).toBeVisible();
  await expect(shortcuts.getByText("Show this shortcut guide")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(shortcuts).toHaveCount(0);

  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.type("?");
  await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Open story entities" }).click();
  const entities = page.getByRole("dialog", { name: "Entities" });
  await expect(entities).toBeVisible();
  await entities.getByRole("heading", { name: "Entities" }).click();
  await page.keyboard.press("/");
  const entityFilter = entities.getByLabel("Filter entities");
  await expect(entityFilter).toBeFocused();
  await entityFilter.fill("?");
  await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toHaveCount(0);
  await entityFilter.fill("");
  await entities.getByRole("button", { name: "Close dialog" }).click();

  await page.getByRole("button", { name: "Open scenes and events" }).click();
  const scenes = page.getByRole("dialog", { name: /Scenes & events/i });
  await expect(scenes).toBeVisible();
  await scenes.getByRole("heading", { name: "Scenes & events" }).click();
  await page.keyboard.press("/");
  const sceneFilter = scenes.getByLabel("Filter scenes", { exact: true });
  await expect(sceneFilter).toBeFocused();
  await sceneFilter.fill("no such scene");
  await expect(scenes.getByText("No matching scenes.")).toBeVisible();
  await sceneFilter.fill("");

  await scenes.getByRole("tab", { name: "Events" }).click();
  await scenes.getByRole("heading", { name: "Scenes & events" }).click();
  await page.keyboard.press("/");
  const eventFilter = scenes.getByLabel("Filter events");
  await expect(eventFilter).toBeFocused();
  await eventFilter.fill("boat");
  await expect(scenes.getByRole("button", { name: /The boat returns/ })).toBeVisible();
  await eventFilter.fill("no such event");
  await expect(scenes.getByText("No matching events.")).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(scenes).toHaveCount(0);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
