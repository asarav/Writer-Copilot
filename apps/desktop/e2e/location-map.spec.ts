import { createEntity, expect, openDemo, test, type Locator, type Page } from "./support/fixtures";

function monitorErrors(page: Page) {
  const externalRequests: string[] = [];
  const pageErrors: string[] = [];
  page.on("request", (request) => {
    const url = request.url();
    if (
      !url.startsWith("http://localhost:1420") &&
      !url.startsWith("data:") &&
      !url.startsWith("blob:")
    ) {
      externalRequests.push(url);
    }
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") pageErrors.push(message.text());
  });
  return { externalRequests, pageErrors };
}

async function openMap(page: Page): Promise<Locator> {
  const dialog = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  if ((await dialog.count()) === 0) {
    await page.getByRole("button", { name: "Project desk" }).click();
  }
  await expect(dialog).toBeVisible();
  await dialog.getByRole("tab", { name: "Narrative structure" }).click();
  await dialog.getByRole("button", { name: "Map", exact: true }).click();
  await expect(
    dialog.getByText("Schematic from parent locations and regions; not real-world geography."),
  ).toBeVisible();
  return dialog;
}

test("explores the demo location map, edits and clears regions, returns from sources, and fits at 760", async ({
  page,
}) => {
  const { externalRequests, pageErrors } = monitorErrors(page);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openDemo(page);
  let dialog = await openMap(page);

  await expect(dialog.getByText("Showing 2 of 2 locations · 1 of 1 regions")).toBeVisible();
  const region = dialog.getByRole("region", { name: "Saltmere" });
  const schematic = region.getByRole("group", { name: "Saltmere region schematic" });
  const saltmereNode = schematic.getByRole("button", { name: "Saltmere, Saltmere region" });
  const inlandNode = schematic.getByRole("button", {
    name: "The Inland Road, Saltmere region",
  });
  await expect(saltmereNode).toBeVisible();
  await expect(inlandNode).toBeVisible();

  await saltmereNode.click();
  const inspector = dialog.getByRole("complementary");
  await expect(inspector.getByRole("heading", { name: "Saltmere" })).toBeVisible();
  await expect(inspector.getByText("Derived from location name")).toBeVisible();
  await expect(inspector.getByRole("button", { name: "The Harbour Office" })).toBeVisible();
  await expect(inspector.getByText("The return")).toBeVisible();
  await expect(inspector.getByText("The boat returns")).toBeVisible();
  await expect(inspector.getByText(/The tide went out at dawn/)).toBeVisible();

  await saltmereNode.focus();
  await page.keyboard.press("ArrowRight");
  await expect(inlandNode).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(inspector.getByRole("heading", { name: "The Inland Road" })).toBeVisible();
  await page.keyboard.press("Home");
  await expect(saltmereNode).toBeFocused();
  await page.keyboard.press("End");
  await expect(inlandNode).toBeFocused();

  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("/");
  await expect(dialog.getByLabel("Search locations")).toBeFocused();
  await dialog.getByLabel("Search locations").fill("village that no longer exists");
  await expect(dialog.getByText("Showing 1 of 2 locations · 1 of 1 regions")).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "The Inland Road, Saltmere region" }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Reset filters" }).click();
  await expect(dialog.getByText("Showing 2 of 2 locations · 1 of 1 regions")).toBeVisible();

  await inlandNode.click();
  await inspector.getByRole("button", { name: "Edit region" }).click();
  let regionDialog = page.getByRole("dialog", { name: "Edit region for The Inland Road." });
  await expect(regionDialog.getByLabel("Region")).toBeFocused();
  await regionDialog.getByRole("button", { name: "Save region" }).click();
  await expect(regionDialog.getByRole("alert")).toHaveText("Enter a region name before saving.");
  await regionDialog.getByLabel("Region").fill("The coast");
  await page.keyboard.press("Control+Enter");
  await expect(regionDialog).toHaveCount(0);
  await expect(inspector.getByText("The coast", { exact: true })).toBeVisible();
  await expect(inspector.getByText("Yours", { exact: true })).toBeVisible();
  await expect(dialog.getByRole("region", { name: "The coast" })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  dialog = await openMap(page);
  await expect(dialog.getByRole("region", { name: "The coast" })).toBeVisible();
  await dialog.getByRole("button", { name: "The Inland Road, The coast region" }).click();
  const reloadedInspector = dialog.getByRole("complementary");
  await expect(reloadedInspector.getByText("Yours", { exact: true })).toBeVisible();
  await reloadedInspector.getByRole("button", { name: "Edit region" }).click();
  regionDialog = page.getByRole("dialog", { name: "Edit region for The Inland Road." });
  await expect(regionDialog.getByLabel("Region")).toHaveValue("The coast");
  await regionDialog.getByRole("button", { name: "Clear saved region" }).click();
  await expect(regionDialog).toHaveCount(0);
  await expect(reloadedInspector.getByText("Derived from Saltmere", { exact: true })).toBeVisible();
  await expect(dialog.getByRole("region", { name: "Saltmere" })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  dialog = await openMap(page);
  await expect(dialog.getByRole("region", { name: "Saltmere" })).toBeVisible();
  await expect(dialog.getByRole("region", { name: "The coast" })).toHaveCount(0);

  await dialog.getByRole("button", { name: "Saltmere, Saltmere region" }).click();
  const sourceInspector = dialog.getByRole("complementary");
  await sourceInspector.getByRole("button", { name: "Open source" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Source opened.")).toBeVisible();
  await page.getByRole("button", { name: "Back to map" }).click();
  dialog = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Map", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(
    dialog.getByText("Schematic from parent locations and regions; not real-world geography."),
  ).toBeVisible();

  await dialog.getByRole("button", { name: "Table view" }).click();
  const table = dialog.getByRole("region", { name: "Locations table" });
  await expect(table).toBeVisible();
  await expect(table.getByRole("columnheader", { name: "Location" })).toBeVisible();
  await expect(table.getByRole("columnheader", { name: "Region" })).toBeVisible();
  await expect(table.getByRole("columnheader", { name: "Source" })).toBeVisible();
  await expect(table.getByRole("columnheader", { name: "Parent" })).toBeVisible();
  await expect(table.getByRole("columnheader", { name: "Profile" })).toBeVisible();
  await expect(table.getByRole("columnheader", { name: "Linked records" })).toBeVisible();
  await expect(table.getByRole("row")).toHaveCount(3);
  await table.getByRole("button", { name: "The Inland Road" }).click();
  await expect(
    dialog.getByRole("complementary").getByRole("heading", { name: "The Inland Road" }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Show schematic" }).click();
  await expect(dialog.getByRole("group", { name: "Saltmere region schematic" })).toBeVisible();

  await page.setViewportSize({ width: 760, height: 900 });
  await expect(dialog.getByRole("region", { name: "Saltmere" })).toBeVisible();
  await expect(dialog.getByRole("complementary")).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1),
  ).toBe(false);
  const box = await dialog.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(761);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.y + box!.height).toBeLessThanOrEqual(901);

  expect(externalRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("adds a location, assigns a region, and opens the location, scene, and event records", async ({
  page,
}) => {
  const { externalRequests, pageErrors } = monitorErrors(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openDemo(page);

  await page.getByRole("button", { name: "Open Entities" }).click();
  const entities = page.getByRole("dialog", { name: "Entities" });
  await createEntity(page, entities, "The North Quay", { kind: "location" });
  await entities.getByRole("button", { name: "Close dialog" }).click();
  await expect(entities).toHaveCount(0);

  let dialog = await openMap(page);
  await expect(dialog.getByText("Showing 3 of 3 locations · 2 of 2 regions")).toBeVisible();
  await dialog.getByRole("button", { name: "The North Quay, The North Quay region" }).click();
  let inspector = dialog.getByRole("complementary");
  await expect(inspector.getByRole("heading", { name: "The North Quay" })).toBeVisible();
  await expect(inspector.getByText("No profile")).toBeVisible();
  await inspector.getByRole("button", { name: "Edit region" }).click();
  const regionDialog = page.getByRole("dialog", { name: "Edit region for The North Quay." });
  await regionDialog.getByLabel("Region").fill("Saltmere");
  await regionDialog.getByRole("button", { name: "Save region" }).click();
  await expect(regionDialog).toHaveCount(0);
  await expect(inspector.getByText("Saltmere", { exact: true })).toBeVisible();
  await expect(inspector.getByText("Yours", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Showing 3 of 3 locations · 1 of 1 regions")).toBeVisible();

  await inspector.getByRole("button", { name: "Open location" }).click();
  await expect(dialog).toHaveCount(0);
  const openedEntities = page.getByRole("dialog", { name: "Entities" });
  await expect(openedEntities).toBeVisible();
  await expect(openedEntities.getByRole("heading", { name: "The North Quay" })).toBeVisible();
  await openedEntities.getByRole("button", { name: "Close dialog" }).click();
  await expect(openedEntities).toHaveCount(0);

  dialog = await openMap(page);
  await dialog.getByRole("button", { name: "Saltmere, Saltmere region" }).click();
  inspector = dialog.getByRole("complementary");
  await inspector.getByRole("button", { name: "Open scene" }).click();
  await expect(dialog).toHaveCount(0);
  let drawer = page.getByRole("dialog", { name: /Scenes & events/i });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("heading", { name: "The return" })).toBeVisible();
  await drawer.getByRole("button", { name: "Close dialog" }).click();
  await expect(drawer).toHaveCount(0);

  dialog = await openMap(page);
  await dialog.getByRole("button", { name: "Saltmere, Saltmere region" }).click();
  inspector = dialog.getByRole("complementary");
  await inspector.getByRole("button", { name: "Open event" }).click();
  await expect(dialog).toHaveCount(0);
  drawer = page.getByRole("dialog", { name: /Scenes & events/i });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("heading", { name: "The boat returns" })).toBeVisible();
  await drawer.getByRole("button", { name: "Close dialog" }).click();
  await expect(drawer).toHaveCount(0);

  expect(externalRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("shows an empty map state for a new project and points to Entities", async ({ page }) => {
  const { externalRequests, pageErrors } = monitorErrors(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await page.getByRole("button", { name: /new project/i }).click();
  const createDialog = page.getByRole("dialog", { name: "Give the work a name." });
  await createDialog.getByLabel("Project name").fill("Empty map book");
  await createDialog.getByLabel("Project location").fill("~");
  await createDialog.getByRole("button", { name: "Create project" }).click();
  await expect(createDialog).toHaveCount(0);
  await expect(page.getByText(/This project is empty/)).toBeVisible();

  await page.getByRole("button", { name: "Project desk" }).click();
  const dialog = page.getByRole("dialog", { name: "Empty map book" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("tab", { name: "Narrative structure" }).click();
  await dialog.getByRole("button", { name: "Map", exact: true }).click();
  await expect(dialog.getByText("No locations yet.")).toBeVisible();
  await dialog.getByRole("button", { name: "Open Entities" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Entities" })).toBeVisible();

  expect(externalRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});
