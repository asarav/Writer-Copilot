import { createEntity, expect, openDemo, test, type Locator, type Page } from "./support/fixtures";

const OFFICE_ID = "11000000-0000-7000-8000-000000000204";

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

async function openNarrative(page: Page): Promise<Locator> {
  await page.getByRole("button", { name: "Project health and settings" }).click();
  const dialog = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("tab", { name: "Narrative structure" }).click();
  return dialog;
}

test("creates story records, explores graph and timeline orders, jumps to an entity, and fits at 760", async ({
  page,
}) => {
  const { externalRequests, pageErrors } = monitorErrors(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openDemo(page);

  const entities = page.getByRole("dialog", { name: "Entities" });
  await page.getByRole("button", { name: "Open story entities" }).click();
  await expect(entities).toBeVisible();
  await createEntity(page, entities, "Mara Venn", {
    kind: "character",
    description: "Returns home to chart the missing road.",
  });
  await entities.getByRole("button", { name: "Add relationship" }).click();
  const relationshipDialog = page.getByRole("dialog", { name: "Add a relationship." });
  await relationshipDialog.getByLabel("Other entity").selectOption(OFFICE_ID);
  await relationshipDialog.getByLabel("Kind").fill("keeper");
  await relationshipDialog.getByLabel("Label", { exact: true }).fill("keeps records at");
  await relationshipDialog.getByRole("button", { name: "Add relationship" }).click();
  await expect(entities.getByText("keeps records at", { exact: true })).toBeVisible();
  await entities.getByRole("button", { name: "Close dialog" }).click();
  await expect(entities).toHaveCount(0);

  await page.getByRole("button", { name: "Open scenes and events" }).click();
  const scenes = page.getByRole("dialog", { name: /Scenes & events/i });
  await expect(scenes).toBeVisible();
  await scenes.getByRole("button", { name: "New scene" }).click();
  let recordDialog = page.getByRole("dialog", { name: "Mark a new scene." });
  await recordDialog.getByLabel("Title").fill("The chart room");
  await recordDialog.getByLabel("Story", { exact: true }).fill("2");
  await recordDialog.getByLabel("Manuscript", { exact: true }).fill("2");
  await recordDialog.getByRole("button", { name: "Add scene" }).click();
  await expect(scenes.getByRole("heading", { name: "The chart room" })).toBeVisible();

  await scenes.getByRole("tab", { name: "Events" }).click();
  await scenes.getByRole("button", { name: "New event" }).click();
  recordDialog = page.getByRole("dialog", { name: "Enter a new event." });
  await recordDialog.getByLabel("Title").fill("The lamp goes out");
  await recordDialog.getByLabel("Story", { exact: true }).fill("3");
  await recordDialog.getByLabel("Reveal", { exact: true }).fill("2");
  await recordDialog.getByRole("button", { name: "Add event" }).click();
  await expect(scenes.getByRole("heading", { name: "The lamp goes out" })).toBeVisible();
  await scenes.getByRole("button", { name: "Close dialog" }).click();
  await expect(scenes).toHaveCount(0);

  let dialog = await openNarrative(page);
  await expect(dialog.getByText(/Only saved relationships are drawn/)).toBeVisible();
  await expect(dialog.getByText("Showing 5 of 5 entities · 5 of 5 relationships")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Story graph" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("/");
  await expect(dialog.getByLabel("Search graph")).toBeFocused();
  await dialog.getByLabel("Search graph").fill("Saltmere");
  await expect(dialog.getByText("Showing 1 of 5 entities · 0 of 5 relationships")).toBeVisible();
  await dialog.getByRole("button", { name: "Reset filters" }).click();
  await dialog.getByLabel("Search graph").fill("");
  await dialog.getByLabel("Entity kind").selectOption("institution");
  await expect(dialog.getByText("Showing 1 of 5 entities · 0 of 5 relationships")).toBeVisible();
  await dialog.getByRole("button", { name: "Reset filters" }).click();
  await dialog.getByLabel("Relationship kind").selectOption("keeper");
  await expect(dialog.getByText("Showing 5 of 5 entities · 1 of 5 relationships")).toBeVisible();
  await dialog.getByRole("button", { name: "Reset filters" }).click();

  const graph = dialog.getByRole("group", { name: "Story graph" });
  await graph.getByRole("button").first().focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(
    dialog.getByRole("complementary").getByRole("heading", { name: "Mara Venn" }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Open entity" }).click();
  await expect(dialog).toHaveCount(0);
  const focusedEntities = page.getByRole("dialog", { name: "Entities" });
  await expect(focusedEntities.getByRole("heading", { name: "Mara Venn" })).toBeVisible();
  await expect(focusedEntities.getByText("keeps records at", { exact: true })).toBeVisible();
  await focusedEntities.getByRole("button", { name: "Close dialog" }).click();
  await expect(focusedEntities).toHaveCount(0);

  dialog = await openNarrative(page);
  await dialog.getByRole("button", { name: "Timeline", exact: true }).click();
  await expect(dialog.getByText("Showing 4 of 4 items by story order")).toBeVisible();
  const storyList = dialog.getByRole("list", { name: "Ordered timeline by Story order" });
  await expect(storyList.getByRole("button")).toHaveCount(4);
  await expect(storyList.getByRole("button", { name: /The chart room/ })).toBeVisible();
  await expect(storyList.getByRole("button", { name: /The lamp goes out/ })).toBeVisible();

  await dialog.getByRole("button", { name: "Reveal order" }).click();
  await expect(dialog.getByText("Showing 4 of 4 items by reveal order")).toBeVisible();
  await expect(dialog.getByText("No order set · 1")).toBeVisible();
  await expect(
    dialog
      .getByRole("list", { name: /Unplaced timeline items without Reveal order/ })
      .getByRole("button", { name: /The chart room/ }),
  ).toBeVisible();

  await dialog.getByRole("button", { name: "Manuscript order" }).click();
  await expect(dialog.getByText("Showing 4 of 4 items by manuscript order")).toBeVisible();
  await expect(
    dialog
      .getByRole("list", { name: /Unplaced timeline items without Manuscript order/ })
      .getByRole("button", { name: /The lamp goes out/ }),
  ).toBeVisible();

  await dialog.getByRole("button", { name: "Table view" }).click();
  await expect(dialog.getByRole("region", { name: "Scenes table" })).toBeVisible();
  await expect(dialog.getByRole("region", { name: "Events table" })).toBeVisible();
  await expect(
    dialog.getByRole("region", { name: "Scenes table" }).getByRole("columnheader", {
      name: "Manuscript order",
    }),
  ).toBeVisible();

  await page.setViewportSize({ width: 760, height: 900 });
  await expect(
    dialog
      .getByRole("region", { name: "Scenes table" })
      .getByRole("button", { name: "The chart room" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1),
  ).toBe(false);
  const box = await dialog.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(761);

  expect(externalRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});
