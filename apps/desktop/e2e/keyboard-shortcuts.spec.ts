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
    shortcuts.getByText("Focus search or filters in the open list or board view"),
  ).toBeVisible();
  await expect(
    shortcuts.getByText("Move through lists, story graph nodes, map locations, and Project tabs"),
  ).toBeVisible();
  await expect(shortcuts.getByText("Open the Go-to palette")).toBeVisible();
  await expect(shortcuts.getByText("Show this shortcut guide")).toBeVisible();
  const shortcutList = shortcuts.getByRole("region", { name: "Shortcut list" });
  await shortcutList.focus();
  const scrollBefore = await shortcutList.evaluate((node) => node.scrollTop);
  await page.keyboard.press("PageDown");
  await expect
    .poll(() => shortcutList.evaluate((node) => node.scrollTop))
    .toBeGreaterThan(scrollBefore);
  await page.keyboard.press("Escape");
  await expect(shortcuts).toHaveCount(0);

  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.type("?");
  await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Open Entities" }).click();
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

  await page.getByRole("button", { name: "Open Scenes & events" }).click();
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

test("opens the Go-to palette with Ctrl+K, filters, navigates, and stays out of dialogs", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openDemo(page);

  const goToButton = page.getByRole("button", { name: "Go to…" });
  await goToButton.click();
  const palette = page.getByRole("dialog", { name: "Go to" });
  await expect(palette).toBeVisible();
  const input = palette.getByRole("combobox", { name: "Find a destination" });
  await expect(input).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(palette).toHaveCount(0);
  await expect(goToButton).toBeFocused();

  await page.keyboard.press("Control+k");
  await expect(palette).toBeVisible();
  await input.fill("timeline");
  await expect(palette.getByRole("option", { name: /Timeline/ })).toBeVisible();
  await page.keyboard.press("Enter");
  const project = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await expect(project).toBeVisible();
  await expect(project.getByRole("tab", { name: "Narrative structure" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(project.getByRole("button", { name: "Timeline", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await page.keyboard.press("Control+k");
  await expect(palette).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(project).toHaveCount(0);

  await page.getByRole("button", { name: "Open Entities" }).click();
  const entities = page.getByRole("dialog", { name: "Entities" });
  await expect(entities).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(palette).toHaveCount(0);
});
