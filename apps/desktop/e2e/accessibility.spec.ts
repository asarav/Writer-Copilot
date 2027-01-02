import AxeBuilder from "@axe-core/playwright";
import { createEntity, expect, openProjectDialog, test, type Locator } from "./support/fixtures";
import { openContinuity, seedContinuityFixtures } from "./support/continuity";

test.use({ reducedMotion: "reduce" });

async function waitForAnimations(locator: Locator) {
  await locator.evaluate((node) =>
    Promise.allSettled(
      node.getAnimations({ subtree: true }).map((animation) => animation.finished),
    ),
  );
}

test("the project home has no automatically detectable accessibility violations", async ({
  page,
}) => {
  await page.goto("/");
  const heading = page.getByRole("heading", { name: /Write the thing/i });
  await expect(heading).toBeVisible();
  expect(await heading.evaluate((node) => getComputedStyle(node).animationDelay)).toBe("0s");

  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();

  expect(results.violations).toEqual([]);
});

test("the writing workspace has no automatically detectable accessibility violations", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);

  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();

  expect(results.violations).toEqual([]);
});

test("the Go-to palette has no detectable accessibility violations", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await page.keyboard.press("Control+k");
  const palette = page.getByRole("dialog", { name: "Go to" });
  await expect(palette).toBeVisible();
  await waitForAnimations(palette);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(results.violations).toEqual([]);
});

test("the search dialog options and results have no detectable accessibility violations", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await page.getByRole("button", { name: "Search manuscript" }).first().click();
  const dialog = page.getByRole("dialog", { name: /search the manuscript/i });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Search manuscript").fill("harbour");
  await dialog.getByRole("button", { name: "Whole word" }).click();
  await dialog.getByLabel("Revision scope").selectOption("all");
  await expect(dialog.getByRole("button", { name: /open a map of small lies/i })).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
  await waitForAnimations(dialog);

  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();

  expect(results.violations).toEqual([]);
});

test("the historical source dialog has no detectable accessibility violations", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  const editor = page.locator(".tiptap");
  await editor.click();
  await editor.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("The harbour held its breath.");
  await page.keyboard.press("Control+s");
  await expect(page.getByRole("status")).toContainText(/Revision 2 committed/, {
    timeout: 10_000,
  });
  await editor.click();
  await editor.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("The road went inland.");
  await page.keyboard.press("Control+s");
  await expect(page.getByRole("status")).toContainText(/Revision 3 committed/, {
    timeout: 10_000,
  });

  await page.getByRole("button", { name: "Search manuscript" }).first().click();
  const search = page.getByRole("dialog", { name: /search the manuscript/i });
  await search.getByLabel("Search manuscript").fill("harbour");
  await search.getByLabel("Revision scope").selectOption("historical");
  await search.getByRole("button", { name: /open the salt road, revision 2/i }).click();
  const dialog = page.getByRole("dialog", { name: "The Salt Road" });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("mark").first()).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
  await waitForAnimations(dialog);

  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();

  expect(results.violations).toEqual([]);
});

test("the entity drawer and create dialog have no detectable accessibility violations", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await page.getByRole("button", { name: "Open Entities" }).click();
  const drawer = page.getByRole("dialog", { name: "Entities" });
  await expect(drawer).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);

  const drawerResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(drawerResults.violations).toEqual([]);

  await drawer.getByRole("button", { name: "New entity" }).click();
  await expect(page.getByRole("dialog", { name: /Name a new entity/i })).toBeVisible();
  const dialogResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(dialogResults.violations).toEqual([]);
});

test("the supersede confirmation has no detectable accessibility violations", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await page.getByRole("button", { name: "Open Entities" }).click();
  const drawer = page.getByRole("dialog", { name: "Entities" });

  await drawer.getByRole("button", { name: "New entity" }).click();
  const entityDialog = page.getByRole("dialog", { name: /Name a new entity/i });
  await entityDialog.getByLabel("Name").fill("Mara");
  await entityDialog.getByRole("button", { name: "Add entity" }).click();
  await expect(drawer.getByRole("heading", { name: "Mara" })).toBeVisible();

  await drawer.getByRole("button", { name: "Add fact" }).click();
  const factDialog = page.getByRole("dialog", { name: "Add a fact." });
  await factDialog.getByLabel("Predicate").fill("carries");
  await factDialog.getByLabel("Object value").fill("a knife");
  await factDialog.getByRole("button", { name: "Add fact" }).click();
  await expect(drawer.getByText("Unreviewed")).toBeVisible();

  await drawer.getByRole("button", { name: "Supersede" }).click();
  const confirmation = page.getByRole("dialog", { name: "Supersede this fact?" });
  await expect(confirmation).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);

  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(results.violations).toEqual([]);
});

test("the relationship dialog and supersede confirmation have no detectable accessibility violations", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await page.getByRole("button", { name: "Open Entities" }).click();
  const drawer = page.getByRole("dialog", { name: "Entities" });

  for (const description of ["Returns home.", "A different Mara."]) {
    await drawer.getByRole("button", { name: "New entity" }).click();
    const entityDialog = page.getByRole("dialog", { name: /Name a new entity/i });
    await entityDialog.getByLabel("Name").fill("Mara");
    await entityDialog.getByLabel("Description").fill(description);
    await entityDialog.getByRole("button", { name: "Add entity" }).click();
    await expect(drawer.getByRole("heading", { name: "Mara" })).toBeVisible();
  }

  await drawer.getByRole("button", { name: /^Mara/ }).first().click();
  await drawer.getByRole("button", { name: "Add relationship" }).click();
  const dialog = page.getByRole("dialog", { name: "Add a relationship." });
  await expect(dialog).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 10_000 });
  const dialogResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(dialogResults.violations).toEqual([]);

  await dialog.getByLabel("Kind").fill("rival");
  await dialog.getByLabel("Label", { exact: true }).fill("rival of");
  await dialog.getByRole("button", { name: "Add relationship" }).click();
  const card = drawer.locator("li").filter({ hasText: "rival of" });
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "Supersede" }).click();
  const confirmation = page.getByRole("dialog", { name: "Supersede this relationship?" });
  await expect(confirmation).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 10_000 });
  const confirmationResults = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  expect(confirmationResults.violations).toEqual([]);
});

test("the narrative structure dialogs have no detectable accessibility violations", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await page.getByRole("button", { name: "Project desk" }).click();
  const dialog = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await dialog.getByRole("tab", { name: "Narrative structure" }).click();
  await dialog.getByRole("button", { name: "Frames & timelines" }).click();
  await expect(dialog.getByText("Outer frame")).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);

  const structureResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(structureResults.violations).toEqual([]);

  await dialog.getByRole("button", { name: "Add root frame" }).click();
  const frameDialog = page.getByRole("dialog", { name: "Add a frame." });
  await expect(frameDialog).toBeVisible();
  const frameResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(frameResults.violations).toEqual([]);
  await frameDialog.getByLabel("Label").fill("Mirror world");
  await frameDialog.getByRole("button", { name: "Add frame" }).click();
  await expect(dialog.getByText("Mirror world")).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 10_000 });

  await dialog.getByRole("button", { name: "Add story timeline" }).click();
  const timelineDialog = page.getByRole("dialog", { name: "Add a timeline." });
  await expect(timelineDialog).toBeVisible();
  await waitForAnimations(timelineDialog);
  const timelineResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(timelineResults.violations).toEqual([]);
  await timelineDialog.getByLabel("Label").fill("Main line");
  await timelineDialog.getByRole("button", { name: "Add timeline" }).click();
  await expect(dialog.getByText("Main line")).toBeVisible();

  await dialog.getByRole("button", { name: "Archive Main line" }).click();
  const confirmation = page.getByRole("dialog", { name: "Archive this timeline?" });
  await expect(confirmation).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 10_000 });
  const archiveResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(archiveResults.violations).toEqual([]);
});

test("the story graph, timeline, and relationship table have no detectable accessibility violations", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await page.getByRole("button", { name: "Project desk" }).click();
  const dialog = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await dialog.getByRole("tab", { name: "Narrative structure" }).click();
  await expect(dialog.getByText(/Only saved relationships are drawn/)).toBeVisible();
  await expect(dialog.getByText("Showing 5 of 5 entities · 4 of 4 relationships")).toBeVisible();
  await waitForAnimations(dialog);
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
  ).toEqual([]);

  await dialog.getByRole("button", { name: "Timeline", exact: true }).click();
  await expect(dialog.getByText("Showing 2 of 2 items by story order")).toBeVisible();
  await waitForAnimations(dialog);
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
  ).toEqual([]);

  await dialog.getByRole("button", { name: "Story graph" }).click();
  await dialog.getByRole("button", { name: "Table view" }).click();
  await expect(dialog.getByRole("region", { name: "Relationships table" })).toBeVisible();
  await waitForAnimations(dialog);
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
  ).toEqual([]);

  await page.setViewportSize({ width: 760, height: 900 });
  await dialog.getByRole("button", { name: "Show graph" }).click();
  await expect(dialog.getByRole("group", { name: "Story graph" })).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1),
  ).toBe(false);
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
  ).toEqual([]);
});

test("the style profile tab and form have no detectable accessibility violations", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await page.getByRole("button", { name: "Project desk" }).click();
  const dialog = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await dialog.getByRole("tab", { name: "Style profile" }).click();
  await expect(dialog.getByText("No style profile yet")).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);

  const emptyResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(emptyResults.violations).toEqual([]);

  await dialog.getByRole("button", { name: "Create style profile" }).click();
  await expect(dialog.getByLabel("Audience")).toBeVisible();
  const formResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(formResults.violations).toEqual([]);
});

test("the mentions tab, list, and review dialog have no detectable accessibility violations", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await page.getByRole("button", { name: "Open Entities" }).click();
  const drawer = page.getByRole("dialog", { name: "Entities" });
  await drawer.getByRole("button", { name: "New entity" }).click();
  const entityDialog = page.getByRole("dialog", { name: /Name a new entity/i });
  await entityDialog.getByLabel("Name").fill("Mara");
  await entityDialog.getByRole("button", { name: "Add entity" }).click();
  await expect(drawer.getByRole("heading", { name: "Mara" })).toBeVisible();
  await drawer.getByRole("button", { name: "Close dialog" }).click();

  await page.getByRole("button", { name: "Project desk" }).click();
  const dialog = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await dialog.getByRole("tab", { name: "Mentions" }).click();
  await dialog.getByRole("button", { name: "Scan project" }).click();
  await expect(dialog.getByText("2 mentions")).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);

  const listResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(listResults.violations).toEqual([]);

  await dialog.getByRole("button", { name: "Review" }).first().click();
  const review = page.getByRole("dialog", { name: /Review “Mara”/ });
  await expect(review).toBeVisible();
  await waitForAnimations(review);
  const reviewResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(reviewResults.violations).toEqual([]);
});

test("the shared review queue and its dialogs have no detectable accessibility violations", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await page.getByRole("button", { name: "Open Scenes & events" }).click();
  const drawer = page.getByRole("dialog", { name: /Scenes & events/i });
  await drawer.getByRole("tab", { name: "Proposals" }).click();
  await drawer.getByRole("button", { name: "Scan chapters" }).click();
  await expect(drawer.getByText("Scene proposal").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).not.toBeVisible();

  await page.getByRole("button", { name: "Project desk" }).click();
  const dialog = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await dialog.getByRole("tab", { name: "Review" }).click();
  await expect(dialog.getByRole("heading", { name: "Review queue" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Open source" }).first()).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);

  const queueResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(queueResults.violations).toEqual([]);

  await dialog.getByRole("button", { name: "Select all shown" }).click();
  await dialog.getByRole("button", { name: "Reject selected" }).click();
  const batchDialog = page.getByRole("dialog", { name: "Reject selected review items" });
  await expect(batchDialog).toBeVisible();
  await waitForAnimations(batchDialog);
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
  ).toEqual([]);
  await batchDialog.getByRole("button", { name: "Cancel" }).click();
  await expect(batchDialog).toBeHidden();

  await dialog.getByRole("button", { name: "Review", exact: true }).first().click();
  const review = page.getByRole("dialog", { name: "Review this scene." });
  await expect(review).toBeVisible();
  await waitForAnimations(review);
  const reviewResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(reviewResults.violations).toEqual([]);
});

test("the scenes and events surfaces have no detectable accessibility violations", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await page.getByRole("button", { name: "Open Scenes & events" }).click();
  const drawer = page.getByRole("dialog", { name: /Scenes & events/i });
  await expect(drawer).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);

  const drawerResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(drawerResults.violations).toEqual([]);

  await drawer.getByRole("button", { name: "New scene" }).click();
  const sceneDialog = page.getByRole("dialog", { name: "Mark a new scene." });
  await expect(sceneDialog).toBeVisible();
  await waitForAnimations(sceneDialog);
  const sceneResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(sceneResults.violations).toEqual([]);
  await sceneDialog.getByLabel("Title").fill("The harbour at dusk");
  await sceneDialog.getByRole("button", { name: "Add scene" }).click();
  await expect(drawer.getByRole("heading", { name: "The harbour at dusk" })).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 10_000 });

  await drawer.getByRole("tab", { name: "Events" }).click();
  await drawer.getByRole("button", { name: "New event" }).click();
  const eventDialog = page.getByRole("dialog", { name: "Enter a new event." });
  await expect(eventDialog).toBeVisible();
  await waitForAnimations(eventDialog);
  const eventResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(eventResults.violations).toEqual([]);
  await eventDialog.getByLabel("Title").fill("The lamp is lit");
  await eventDialog.getByRole("button", { name: "Add event" }).click();
  await expect(drawer.getByRole("heading", { name: "The lamp is lit" })).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 10_000 });

  await drawer.getByRole("button", { name: "Attach" }).click();
  const evidenceDialog = page.getByRole("dialog", { name: "Attach evidence." });
  await expect(evidenceDialog).toBeVisible();
  await waitForAnimations(evidenceDialog);
  const evidenceResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(evidenceResults.violations).toEqual([]);
  await evidenceDialog.getByRole("button", { name: "Cancel" }).click();

  await drawer.getByRole("button", { name: "Supersede" }).click();
  const confirmation = page.getByRole("dialog", { name: "Supersede this event?" });
  await expect(confirmation).toBeVisible();
  await waitForAnimations(confirmation);
  const confirmationResults = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  expect(confirmationResults.violations).toEqual([]);
  await confirmation.getByRole("button", { name: "Cancel" }).click();

  await drawer.getByRole("tab", { name: "Scenes" }).click();
  await drawer.getByRole("button", { name: /The harbour at dusk/ }).click();
  await drawer.getByRole("button", { name: "Archive" }).click();
  const archiveConfirmation = page.getByRole("dialog", { name: "Archive this record?" });
  await expect(archiveConfirmation).toBeVisible();
  await waitForAnimations(archiveConfirmation);
  const archiveResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(archiveResults.violations).toEqual([]);
});

test("the world profile dialogs have no detectable accessibility violations", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await page.getByRole("button", { name: "Open Entities" }).click();
  const drawer = page.getByRole("dialog", { name: "Entities" });

  await drawer.getByRole("button", { name: "New entity" }).click();
  const entityDialog = page.getByRole("dialog", { name: /Name a new entity/i });
  await entityDialog.getByLabel("Name").fill("The harbour");
  await entityDialog.getByLabel("Kind").selectOption("location");
  await entityDialog.getByRole("button", { name: "Add entity" }).click();
  await expect(drawer.getByRole("heading", { name: "The harbour" })).toBeVisible();

  const record = drawer.getByRole("region", { name: "World profile" });
  await record.getByRole("button", { name: "Create profile" }).click();
  const profileDialog = page.getByRole("dialog", { name: "Write a world profile." });
  await expect(profileDialog).toBeVisible();
  await waitForAnimations(profileDialog);
  const profileResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(profileResults.violations).toEqual([]);
  await profileDialog.getByLabel("Summary").fill("A working harbour.");
  await profileDialog.getByRole("button", { name: "Create profile" }).click();
  await expect(record.getByText("A working harbour.")).toBeVisible();

  await record.getByRole("button", { name: "Attach" }).click();
  const evidenceDialog = page.getByRole("dialog", { name: "Attach evidence." });
  await expect(evidenceDialog).toBeVisible();
  await waitForAnimations(evidenceDialog);
  const evidenceResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(evidenceResults.violations).toEqual([]);
  await evidenceDialog.getByRole("button", { name: "Cancel" }).click();

  await record.getByRole("button", { name: "Archive" }).click();
  const archiveDialog = page.getByRole("dialog", { name: "Archive this world profile?" });
  await expect(archiveDialog).toBeVisible();
  await waitForAnimations(archiveDialog);
  const archiveResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(archiveResults.violations).toEqual([]);
});

test("the extraction proposals queue has no detectable accessibility violations", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await page.getByRole("button", { name: "Open Scenes & events" }).click();
  const drawer = page.getByRole("dialog", { name: /Scenes & events/i });
  await drawer.getByRole("tab", { name: "Proposals" }).click();
  await drawer.getByRole("button", { name: "Scan chapters" }).click();
  await expect(drawer.getByText("Scene proposal").first()).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 10_000 });

  const queueResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(queueResults.violations).toEqual([]);

  await drawer.getByRole("button", { name: "Review", exact: true }).first().click();
  const review = page.getByRole("dialog", { name: "Review this scene." });
  await expect(review).toBeVisible();
  await waitForAnimations(review);
  const reviewResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(reviewResults.violations).toEqual([]);
});

test("the import dialog has no automatically detectable accessibility violations", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await page.getByRole("button", { name: "Import manuscript file" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();

  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();

  expect(results.violations).toEqual([]);
});

test("the history drawer has no automatically detectable accessibility violations", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await page.getByRole("button", { name: /open history and snapshots/i }).click();
  await expect(page.getByRole("dialog")).toBeVisible();

  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();

  expect(results.violations).toEqual([]);
});

test("the dialogue attribution queue and review dialog have no detectable accessibility violations", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await page.getByRole("button", { name: "Open Entities" }).click();
  const entities = page.getByRole("dialog", { name: "Entities" });
  await entities.getByRole("button", { name: "New entity" }).click();
  const entityDialog = page.getByRole("dialog", { name: /Name a new entity/i });
  await entityDialog.getByLabel("Name").fill("Mara");
  await entityDialog.getByRole("button", { name: "Add entity" }).click();
  await expect(entities.getByRole("heading", { name: "Mara" })).toBeVisible();
  await entities.getByRole("button", { name: "Close dialog" }).click();

  const editor = page.locator(".tiptap");
  await editor.click();
  await editor.press("End");
  await page.keyboard.insertText(" Mara said, “Wait.”");
  await expect(page.getByRole("status")).toContainText(/Draft saved/, { timeout: 10_000 });
  await page.keyboard.press("Control+s");
  await expect(page.getByRole("status")).toContainText(/Revision 2 committed/, {
    timeout: 10_000,
  });

  await page.getByRole("button", { name: "Open Scenes & events" }).click();
  const drawer = page.getByRole("dialog", { name: /Scenes & events/i });
  await drawer.getByRole("tab", { name: "Dialogue" }).click();
  await drawer.getByRole("button", { name: "Scan dialogue" }).click();
  await expect(drawer.getByText("Dialogue attribution").first()).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 10_000 });

  const queueResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(queueResults.violations).toEqual([]);

  await drawer.getByRole("button", { name: "Review", exact: true }).first().click();
  const review = page.getByRole("dialog", { name: "Review this line of dialogue." });
  await expect(review).toBeVisible();
  await waitForAnimations(review);
  const reviewResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(reviewResults.violations).toEqual([]);
});

test("the continuity tab, list, review dialog, and stale state have no detectable accessibility violations", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await seedContinuityFixtures(page, { doubleBooking: false });
  const dialog = await openContinuity(page);
  await dialog.getByRole("button", { name: "Scan continuity" }).click();
  await expect(dialog.getByRole("article")).toHaveCount(1);
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);

  const tabResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(tabResults.violations).toEqual([]);

  await dialog.getByRole("button", { name: "Review finding" }).click();
  const review = page.getByRole("dialog", { name: "Review this finding" });
  await expect(review).toBeVisible();
  await waitForAnimations(review);
  const dialogResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(dialogResults.violations).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(review).toHaveCount(0);

  await dialog.getByRole("button", { name: "Close dialog" }).click();
  await expect(dialog).not.toBeVisible();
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

  const staleDialog = await openContinuity(page);
  await expect(staleDialog.getByText(/Stale source\./).first()).toBeVisible();
  const staleResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(staleResults.violations).toEqual([]);
});

test("the character profile section, dialogs, stale evidence, and archived state have no detectable accessibility violations", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await page.getByRole("button", { name: "Open Entities" }).click();
  const drawer = page.getByRole("dialog", { name: "Entities" });
  await drawer.getByRole("button", { name: "New entity" }).click();
  const entityDialog = page.getByRole("dialog", { name: /Name a new entity/i });
  await entityDialog.getByLabel("Name").fill("Mara");
  await entityDialog.getByLabel("Kind").selectOption("character");
  await entityDialog.getByRole("button", { name: "Add entity" }).click();
  await expect(drawer.getByRole("heading", { name: "Mara" })).toBeVisible();

  await drawer.getByRole("button", { name: "Write profile" }).click();
  const profileDialog = page.getByRole("dialog", { name: "Write a character profile." });
  await expect(profileDialog).toBeVisible();
  await waitForAnimations(profileDialog);
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
  ).toEqual([]);
  await profileDialog.getByLabel("Summary").fill("A watchful cartographer.");
  await profileDialog.getByLabel("Temperament").fill("Quiet under pressure.");
  await profileDialog.getByLabel("Speech profile").fill("Short, exact sentences.");
  await profileDialog.getByRole("button", { name: "Create profile" }).click();
  await expect(drawer.getByText("A watchful cartographer.")).toBeVisible();

  const profileSection = drawer.locator("section[aria-labelledby='character-profile-heading']");
  await profileSection.getByRole("button", { name: "Attach" }).click();
  const evidenceDialog = page.getByRole("dialog", { name: "Attach evidence." });
  await evidenceDialog.getByRole("button", { name: "Attach evidence" }).click();
  await expect(profileSection.getByText(/The tide went out at dawn/)).toBeVisible();

  await drawer.getByRole("button", { name: "Add state" }).click();
  const stateDialog = page.getByRole("dialog", { name: "Add a character state." });
  await stateDialog.getByLabel("Label", { exact: true }).fill("Grieving");
  await expect(stateDialog.getByRole("button", { name: "Add state" })).toBeEnabled();
  await waitForAnimations(stateDialog);
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
  ).toEqual([]);
  await stateDialog.getByLabel("Details").fill("Keeps to the stern.");
  await stateDialog.getByRole("button", { name: "Add state" }).click();
  await expect(drawer.getByRole("heading", { name: "Grieving" })).toBeVisible();

  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
  ).toEqual([]);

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

  await page.getByRole("button", { name: "Open Entities" }).click();
  const reopened = page.getByRole("dialog", { name: "Entities" });
  await reopened.getByRole("button", { name: /Mara/ }).first().click();
  await expect(reopened.getByText(/Stale anchor/)).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
  ).toEqual([]);

  await reopened.getByRole("button", { name: "Archive", exact: true }).click();
  const archiveDialog = page.getByRole("dialog", { name: "Archive this character state?" });
  await expect(archiveDialog).toBeVisible();
  await waitForAnimations(archiveDialog);
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
  ).toEqual([]);
  await archiveDialog.getByRole("button", { name: "Archive state" }).click();
  await expect(reopened.getByText(/No temporary states yet/)).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
  ).toEqual([]);
});

test("the knowledge section, dialogs, and reveals surfaces have no detectable accessibility violations at three desktop sizes", async ({
  page,
}) => {
  const claim = "The harbour gate is watched at night.";
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");

  await page.getByRole("button", { name: "Open Entities" }).click();
  const drawer = page.getByRole("dialog", { name: "Entities" });
  await drawer.getByRole("button", { name: "New entity" }).click();
  const entityDialog = page.getByRole("dialog", { name: /Name a new entity/i });
  await entityDialog.getByLabel("Name").fill("Mara");
  await entityDialog.getByLabel("Kind").selectOption("character");
  await entityDialog.getByRole("button", { name: "Add entity" }).click();
  await expect(drawer.getByRole("heading", { name: "Mara" })).toBeVisible();

  const section = drawer.locator("section[aria-labelledby='character-knowledge-heading']");
  await section.getByRole("button", { name: "Add knowledge" }).click();
  let knowledgeDialog = page.getByRole("dialog", { name: "Add character knowledge." });
  await knowledgeDialog.getByLabel("Claim").fill(claim);
  await knowledgeDialog.getByLabel("Stance").selectOption("believes");
  await knowledgeDialog.getByLabel("Accuracy").selectOption("inaccurate");
  await knowledgeDialog.getByRole("button", { name: "Add knowledge" }).click();
  await expect(knowledgeDialog).toHaveCount(0);
  await drawer.getByRole("button", { name: "Close dialog" }).click();

  await page.getByRole("button", { name: "Project desk" }).click();
  let projectDialog = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await projectDialog.getByRole("tab", { name: "Reveals" }).click();
  await projectDialog.getByRole("button", { name: "Add reveal" }).click();
  let revealDialog = page.getByRole("dialog", { name: "Add a reader reveal." });
  await revealDialog.getByLabel("Claim").fill(claim);
  await revealDialog.getByLabel("Committed block").selectOption({ index: 1 });
  await revealDialog.getByRole("button", { name: "Add reveal" }).click();
  await expect(revealDialog).toHaveCount(0);
  await expect(projectDialog.getByText(claim).first()).toBeVisible();
  await projectDialog.getByRole("button", { name: "Close dialog" }).click();

  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 1280, height: 800 },
    { width: 760, height: 900 },
  ]) {
    await page.setViewportSize(viewport);

    await page.getByRole("button", { name: "Open Entities" }).click();
    const openDrawer = page.getByRole("dialog", { name: "Entities" });
    await openDrawer.getByRole("button", { name: /Mara/ }).first().click();
    const openSection = openDrawer.locator(
      "section[aria-labelledby='character-knowledge-heading']",
    );
    await expect(openSection.getByText(claim)).toBeVisible();
    await waitForAnimations(openDrawer);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);

    await openSection.getByRole("button", { name: "Add knowledge" }).click();
    knowledgeDialog = page.getByRole("dialog", { name: "Add character knowledge." });
    await knowledgeDialog.getByLabel("Claim").fill(claim);
    await waitForAnimations(knowledgeDialog);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);
    await knowledgeDialog.getByRole("button", { name: "Cancel" }).click();
    await expect(knowledgeDialog).toHaveCount(0);
    await openDrawer.getByRole("button", { name: "Close dialog" }).click();
    await expect(openDrawer).toHaveCount(0);

    await page.getByRole("button", { name: "Project desk" }).click();
    projectDialog = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
    await projectDialog.getByRole("tab", { name: "Reveals" }).click();
    await expect(projectDialog.getByText(claim).first()).toBeVisible();
    await waitForAnimations(projectDialog);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);

    await projectDialog.getByRole("button", { name: "Add reveal" }).click();
    revealDialog = page.getByRole("dialog", { name: "Add a reader reveal." });
    await revealDialog.getByLabel("Claim").fill(claim);
    await waitForAnimations(revealDialog);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);
    await revealDialog.getByRole("button", { name: "Cancel" }).click();
    await expect(revealDialog).toHaveCount(0);
    await projectDialog.getByRole("button", { name: "Close dialog" }).click();
  }
});

test("the world state history and event consequences surfaces have no detectable accessibility violations at three desktop sizes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");

  await page.getByRole("button", { name: "Open Entities" }).click();
  const drawer = page.getByRole("dialog", { name: "Entities" });
  await createEntity(page, drawer, "Harbour", { kind: "location" });
  const section = drawer.locator("section[aria-labelledby='world-history-heading']");
  await expect(section).toBeVisible();
  await section.getByRole("button", { name: "Record a world change" }).click();
  const transitionDialog = page.getByRole("dialog", { name: "Record a world change." });
  await transitionDialog
    .getByLabel("Triggered by event")
    .selectOption({ label: "The boat returns" });
  await transitionDialog.getByLabel("Prior state").fill("The harbour is open to trade");
  await transitionDialog.getByLabel("New state").fill("The harbour is closed");
  await transitionDialog.getByLabel("Basis").selectOption("hypothesis");
  await transitionDialog.getByRole("button", { name: "Record world change" }).click();
  await expect(transitionDialog).toHaveCount(0);
  await expect(section.getByText("The harbour is closed")).toBeVisible();
  await drawer.getByRole("button", { name: "Close dialog" }).click();
  await expect(drawer).toHaveCount(0);

  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 1280, height: 800 },
    { width: 760, height: 900 },
  ]) {
    await page.setViewportSize(viewport);

    await page.getByRole("button", { name: "Open Entities" }).click();
    const openDrawer = page.getByRole("dialog", { name: "Entities" });
    await openDrawer
      .getByRole("button", { name: /^Harbour/ })
      .first()
      .click();
    const openSection = openDrawer.locator("section[aria-labelledby='world-history-heading']");
    await expect(openSection.getByText("The harbour is closed")).toBeVisible();
    await waitForAnimations(openDrawer);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);

    await openSection.getByRole("button", { name: "Record a world change" }).click();
    const openTransitionDialog = page.getByRole("dialog", { name: "Record a world change." });
    await expect(openTransitionDialog).toBeVisible();
    await waitForAnimations(openTransitionDialog);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);
    await openTransitionDialog.getByRole("button", { name: "Cancel" }).click();
    await expect(openTransitionDialog).toHaveCount(0);
    await openDrawer.getByRole("button", { name: "Close dialog" }).click();
    await expect(openDrawer).toHaveCount(0);

    await page.getByRole("button", { name: "Open Scenes & events" }).click();
    const eventDrawer = page.getByRole("dialog", { name: /Scenes & events/i });
    await eventDrawer.getByRole("tab", { name: "Events" }).click();
    const eventSection = eventDrawer.locator(
      "section[aria-labelledby='world-consequences-heading']",
    );
    await expect(eventSection.getByText("The harbour is closed")).toBeVisible();
    await waitForAnimations(eventDrawer);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);

    await eventSection.getByRole("button", { name: "Add consequence" }).click();
    const consequenceDialog = page.getByRole("dialog", { name: "Record a world change." });
    await expect(consequenceDialog).toBeVisible();
    await waitForAnimations(consequenceDialog);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);
    await consequenceDialog.getByRole("button", { name: "Cancel" }).click();
    await expect(consequenceDialog).toHaveCount(0);
    await eventDrawer.getByRole("button", { name: "Close dialog" }).click();
    await expect(eventDrawer).toHaveCount(0);
  }
});

test("the world rules tab, social response surfaces, and their dialogs have no detectable accessibility violations at three desktop sizes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");

  await page.getByRole("button", { name: "Open Entities" }).click();
  const entities = page.getByRole("dialog", { name: "Entities" });
  await createEntity(page, entities, "Harbour Guild", { kind: "organization" });
  await entities.getByRole("button", { name: "Close dialog" }).click();
  await expect(entities).toHaveCount(0);

  await page.getByRole("button", { name: "Project desk" }).click();
  const projectDialog = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await projectDialog.getByRole("tab", { name: "World rules" }).click();
  await projectDialog.getByRole("button", { name: "Add rule" }).click();
  const ruleDialog = page.getByRole("dialog", { name: "Add a world rule." });
  await ruleDialog.getByLabel("Title").fill("Accessible tide law");
  await ruleDialog.getByLabel("Statement").fill("No boat enters the harbour after dusk.");
  await page.keyboard.press("Control+Enter");
  await expect(ruleDialog).toHaveCount(0);
  await expect(projectDialog.getByText("Accessible tide law")).toBeVisible();
  await projectDialog.getByRole("button", { name: "Close dialog" }).click();
  await expect(projectDialog).toHaveCount(0);

  await page.getByRole("button", { name: "Open Scenes & events" }).click();
  const eventDrawer = page.getByRole("dialog", { name: /Scenes & events/i });
  await eventDrawer.getByRole("tab", { name: "Events" }).click();
  await eventDrawer
    .getByRole("button", { name: /The boat returns/ })
    .first()
    .click();
  const socialSection = eventDrawer.locator("section[aria-labelledby='social-responses-heading']");
  await socialSection.getByRole("button", { name: "Add response" }).click();
  const responseDialog = page.getByRole("dialog", { name: "Add a social response." });
  await responseDialog.getByLabel("Responder entity").selectOption({ label: "Harbour Guild" });
  await responseDialog.getByLabel("Responder label").fill("Guild council");
  await responseDialog.getByLabel("Summary").fill("They oppose the harbour closure.");
  await responseDialog.getByRole("button", { name: "Add response" }).click();
  await expect(responseDialog).toHaveCount(0);
  await expect(socialSection.getByText("They oppose the harbour closure.")).toBeVisible();
  await eventDrawer.getByRole("button", { name: "Close dialog" }).click();
  await expect(eventDrawer).toHaveCount(0);

  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 1280, height: 800 },
    { width: 760, height: 900 },
  ]) {
    await page.setViewportSize(viewport);

    await page.getByRole("button", { name: "Project desk" }).click();
    const openProject = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
    await openProject.getByRole("tab", { name: "World rules" }).click();
    await expect(openProject.getByText("Accessible tide law")).toBeVisible();
    await waitForAnimations(openProject);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);

    await openProject.getByRole("button", { name: "Edit" }).click();
    const editRule = page.getByRole("dialog", { name: "Edit world rule." });
    await expect(editRule).toBeVisible();
    await waitForAnimations(editRule);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);
    await editRule.getByRole("button", { name: "Cancel" }).click();
    await expect(editRule).toHaveCount(0);
    await openProject.getByRole("button", { name: "Close dialog" }).click();
    await expect(openProject).toHaveCount(0);

    await page.getByRole("button", { name: "Open Scenes & events" }).click();
    const openEventDrawer = page.getByRole("dialog", { name: /Scenes & events/i });
    await openEventDrawer.getByRole("tab", { name: "Events" }).click();
    await openEventDrawer
      .getByRole("button", { name: /The boat returns/ })
      .first()
      .click();
    const openSocial = openEventDrawer.locator(
      "section[aria-labelledby='social-responses-heading']",
    );
    await expect(openSocial.getByText("They oppose the harbour closure.")).toBeVisible();
    await waitForAnimations(openEventDrawer);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);

    await openSocial.getByRole("button", { name: "Add response" }).click();
    const openResponseDialog = page.getByRole("dialog", { name: "Add a social response." });
    await expect(openResponseDialog).toBeVisible();
    await waitForAnimations(openResponseDialog);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);
    await openResponseDialog.getByRole("button", { name: "Cancel" }).click();
    await expect(openResponseDialog).toHaveCount(0);
    await openEventDrawer.getByRole("button", { name: "Close dialog" }).click();
    await expect(openEventDrawer).toHaveCount(0);

    await page.getByRole("button", { name: "Open Entities" }).click();
    const openEntities = page.getByRole("dialog", { name: "Entities" });
    await openEntities
      .getByRole("button", { name: /^Harbour Guild/ })
      .first()
      .click();
    const entitySocial = openEntities.locator(
      "section[aria-labelledby='entity-social-responses-heading']",
    );
    await expect(entitySocial.getByText("They oppose the harbour closure.")).toBeVisible();
    await waitForAnimations(openEntities);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);
    await openEntities.getByRole("button", { name: "Close dialog" }).click();
    await expect(openEntities).toHaveCount(0);
  }
});

test("the themes & tone tab, meaning dialogs, and canon overview have no detectable accessibility violations at three desktop sizes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");

  await page.getByRole("button", { name: "Project desk" }).click();
  let projectDialog = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await projectDialog.getByRole("tab", { name: "Themes & tone" }).click();
  await projectDialog.getByRole("button", { name: "Add meaning" }).click();
  const setupDialog = page.getByRole("dialog", { name: "Add a meaning record." });
  await setupDialog.getByLabel("Title").fill("Accessible tide theme");
  await setupDialog.getByLabel("Statement").fill("Return changes what home means.");
  await expect(setupDialog.getByLabel("Frame")).toBeEnabled();
  await expect(setupDialog.getByRole("button", { name: "Add meaning" })).toBeEnabled();
  await page.keyboard.press("Control+Enter");
  await expect(setupDialog).toHaveCount(0);
  await expect(projectDialog.getByText("Accessible tide theme")).toBeVisible();
  await projectDialog.getByRole("button", { name: "Close dialog" }).click();
  await expect(projectDialog).toHaveCount(0);

  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 1280, height: 800 },
    { width: 760, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await page.getByRole("button", { name: "Project desk" }).click();
    projectDialog = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
    await projectDialog.getByRole("tab", { name: "Themes & tone" }).click();
    await expect(projectDialog.getByText("Accessible tide theme")).toBeVisible();
    const tabMetrics = await projectDialog
      .getByRole("tablist", { name: "Project views" })
      .evaluate((node) => ({
        overflow: node.scrollWidth - node.clientWidth,
        tabs: Array.from(node.querySelectorAll('[role="tab"]')).map((tab) => {
          const rect = tab.getBoundingClientRect();
          return { left: rect.left, right: rect.right, width: rect.width, height: rect.height };
        }),
      }));
    expect(tabMetrics.overflow).toBeLessThanOrEqual(1);
    for (const tab of tabMetrics.tabs) {
      expect(tab.width).toBeGreaterThan(0);
      expect(tab.height).toBeGreaterThan(0);
      expect(tab.left).toBeGreaterThanOrEqual(0);
      expect(tab.right).toBeLessThanOrEqual(viewport.width);
    }
    await waitForAnimations(projectDialog);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);

    await projectDialog.getByRole("button", { name: "Edit" }).click();
    const meaningDialog = page.getByRole("dialog", { name: "Edit meaning record." });
    await expect(meaningDialog).toBeVisible();
    const box = await meaningDialog.boundingBox();
    if (!box) throw new Error("The meaning dialog should have a bounding box.");
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    expect(await meaningDialog.evaluate((node) => getComputedStyle(node).overflowY)).toBe("auto");
    await waitForAnimations(meaningDialog);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);
    await meaningDialog.getByRole("button", { name: "Cancel" }).click();
    await expect(meaningDialog).toHaveCount(0);

    await projectDialog.getByRole("tab", { name: "Review" }).click();
    await projectDialog.getByRole("button", { name: "Canon overview" }).click();
    await expect(projectDialog.getByRole("heading", { name: "Canon overview" })).toBeVisible();
    await expect(projectDialog.getByText("Accessible tide theme").first()).toBeVisible();
    await waitForAnimations(projectDialog);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);
    await projectDialog.getByRole("button", { name: "Close dialog" }).click();
    await expect(projectDialog).toHaveCount(0);
  }
});

test("the visual library gallery and dialogs have no detectable accessibility violations", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const projectDialog = await openProjectDialog(page);

  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 1280, height: 800 },
    { width: 760, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await projectDialog.getByRole("tab", { name: "Visuals" }).click();
    await expect(projectDialog.getByRole("heading", { name: "Visuals" })).toBeVisible();
    await expect(
      projectDialog.getByRole("listitem", { name: "Visual asset: Mara at the tideline" }),
    ).toBeVisible();
    await expect(
      projectDialog.getByRole("listitem", { name: "Visual asset: Chart of the missing road" }),
    ).toBeVisible();

    const tabMetrics = await projectDialog
      .getByRole("tablist", { name: "Project views" })
      .evaluate((node) => ({
        overflow: node.scrollWidth - node.clientWidth,
        tabs: Array.from(node.querySelectorAll('[role="tab"]')).map((tab) => {
          const rect = tab.getBoundingClientRect();
          return { left: rect.left, right: rect.right, width: rect.width, height: rect.height };
        }),
      }));
    expect(tabMetrics.overflow).toBeLessThanOrEqual(1);
    for (const tab of tabMetrics.tabs) {
      expect(tab.width).toBeGreaterThan(0);
      expect(tab.height).toBeGreaterThan(0);
      expect(tab.left).toBeGreaterThanOrEqual(0);
      expect(tab.right).toBeLessThanOrEqual(viewport.width);
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1),
    ).toBe(false);
    await waitForAnimations(projectDialog);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);
    const shellBox = await projectDialog.boundingBox();
    if (!shellBox) throw new Error("The project dialog should have a bounding box.");
    expect(shellBox.y).toBeGreaterThanOrEqual(0);
    expect(shellBox.y + shellBox.height).toBeLessThanOrEqual(viewport.height);

    await projectDialog.getByRole("button", { name: "Add visual" }).click();
    const importDialog = page.getByRole("dialog", { name: "Add a visual asset." });
    await expect(importDialog).toBeVisible();
    await expect(importDialog.getByLabel("Title")).toBeFocused();
    const importBox = await importDialog.boundingBox();
    if (!importBox) throw new Error("The import dialog should have a bounding box.");
    expect(importBox.y).toBeGreaterThanOrEqual(0);
    expect(importBox.y + importBox.height).toBeLessThanOrEqual(viewport.height);
    expect(await importDialog.evaluate((node) => getComputedStyle(node).overflowY)).toBe("auto");
    await waitForAnimations(importDialog);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);
    await importDialog.getByRole("button", { name: "Cancel" }).click();
    await expect(importDialog).toHaveCount(0);

    const card = projectDialog.getByRole("listitem", {
      name: "Visual asset: Mara at the tideline",
    });
    await card.getByRole("button", { name: "View details" }).click();
    const detailDialog = page.getByRole("dialog", { name: "Mara at the tideline" });
    await expect(detailDialog).toBeVisible();
    const detailBox = await detailDialog.boundingBox();
    if (!detailBox) throw new Error("The detail dialog should have a bounding box.");
    expect(detailBox.y).toBeGreaterThanOrEqual(0);
    expect(detailBox.y + detailBox.height).toBeLessThanOrEqual(viewport.height);
    expect(await detailDialog.evaluate((node) => getComputedStyle(node).overflowY)).toBe("auto");
    await waitForAnimations(detailDialog);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);
    await detailDialog.getByRole("button", { name: "Close", exact: true }).click();
    await expect(detailDialog).toHaveCount(0);
  }

  await projectDialog.getByRole("button", { name: "Close dialog" }).click();
  await expect(projectDialog).toHaveCount(0);
});

test("the visual boards view, dialogs, and item dialogs have no detectable accessibility violations", async ({
  page,
}) => {
  const projectDialog = await openProjectDialog(page);
  await projectDialog.getByRole("tab", { name: "Visuals" }).click();
  await projectDialog.getByRole("button", { name: "Boards" }).click();
  await expect(projectDialog.getByRole("button", { name: /^Saltmere visual canon/ })).toBeVisible();
  await projectDialog.getByRole("button", { name: /^Saltmere visual canon/ }).click();
  await expect(projectDialog.getByRole("heading", { name: "Saltmere visual canon" })).toBeVisible();

  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 1280, height: 800 },
    { width: 760, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await expect(
      projectDialog.getByRole("listitem", { name: "Board item: Mara at the tideline" }),
    ).toBeVisible();
    expect(
      await projectDialog.evaluate((node) => {
        const dialog = node.closest('[role="dialog"]') ?? node;
        return dialog.scrollWidth > dialog.clientWidth + 1;
      }),
    ).toBe(false);
    await waitForAnimations(projectDialog);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);

    await projectDialog.getByRole("button", { name: "New board" }).click();
    const boardDialog = page.getByRole("dialog", { name: "New board" });
    await expect(boardDialog.getByLabel("Title")).toBeFocused();
    await waitForAnimations(boardDialog);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);
    await boardDialog.getByRole("button", { name: "Cancel" }).click();
    await expect(boardDialog).toHaveCount(0);

    await projectDialog.getByRole("button", { name: "Add item" }).click();
    const itemDialog = page.getByRole("dialog", { name: "Add item to board" });
    await expect(itemDialog.getByLabel("Item type")).toBeVisible();
    const itemBox = await itemDialog.boundingBox();
    if (!itemBox) throw new Error("The item dialog should have a bounding box.");
    expect(itemBox.y).toBeGreaterThanOrEqual(0);
    expect(itemBox.y + itemBox.height).toBeLessThanOrEqual(viewport.height);
    await waitForAnimations(itemDialog);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);
    await itemDialog.getByRole("button", { name: "Cancel" }).click();
    await expect(itemDialog).toHaveCount(0);
  }
});

test("the location map, table, and region dialog have no detectable accessibility violations", async ({
  page,
}) => {
  const projectDialog = await openProjectDialog(page);
  await projectDialog.getByRole("tab", { name: "Narrative structure" }).click();
  await projectDialog.getByRole("button", { name: "Map", exact: true }).click();
  await expect(
    projectDialog.getByText(
      "Schematic from parent locations and regions; not real-world geography.",
    ),
  ).toBeVisible();

  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 1280, height: 800 },
    { width: 760, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await expect(projectDialog.getByRole("region", { name: "Saltmere" })).toBeVisible();
    expect(
      await projectDialog.evaluate((node) => {
        const dialog = node.closest('[role="dialog"]') ?? node;
        return dialog.scrollWidth > dialog.clientWidth + 1;
      }),
    ).toBe(false);
    await waitForAnimations(projectDialog);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);

    await projectDialog.getByRole("button", { name: "Saltmere, Saltmere region" }).click();
    await expect(
      projectDialog.getByRole("complementary").getByRole("heading", { name: "Saltmere" }),
    ).toBeVisible();
    await waitForAnimations(projectDialog);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);

    await projectDialog.getByRole("button", { name: "Edit region" }).click();
    const regionDialog = page.getByRole("dialog", { name: "Edit region for Saltmere." });
    await expect(regionDialog.getByLabel("Region")).toBeFocused();
    await waitForAnimations(regionDialog);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(regionDialog).toHaveCount(0);

    await projectDialog.getByRole("button", { name: "Table view" }).click();
    await expect(projectDialog.getByRole("region", { name: "Locations table" })).toBeVisible();
    await waitForAnimations(projectDialog);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);
    await projectDialog.getByRole("button", { name: "Show schematic" }).click();
    await expect(
      projectDialog.getByRole("group", { name: "Saltmere region schematic" }),
    ).toBeVisible();
  }
});

test("the archive import dialog has no detectable accessibility violations", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Import archive" }).click();
  const dialog = page.getByRole("dialog", { name: "Import a project archive" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Archive file").fill("exports/my-novel.coauthorarchive");
  await dialog.getByRole("button", { name: "Check archive" }).click();
  await expect(dialog.getByText("Archive preview")).toBeVisible();
  await waitForAnimations(dialog);
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
  ).toEqual([]);
});

test("the Overview editorial brief has no detectable accessibility violations at three desktop sizes", async ({
  page,
}) => {
  const project = await openProjectDialog(page);
  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 1024, height: 768 },
    { width: 760, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await project.getByRole("tab", { name: "Overview" }).click();
    await expect(project.getByRole("heading", { name: "Editorial brief" })).toBeVisible();
    await waitForAnimations(project);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);
  }
});

test("the Local assistant settings dialog has no detectable accessibility violations at three desktop sizes", async ({
  page,
}) => {
  const project = await openProjectDialog(page);
  await project.getByRole("tab", { name: "Overview" }).click();
  await project.getByRole("button", { name: /Local assistant settings/ }).click();
  const dialog = page.getByRole("dialog", { name: "Local assistant" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Local endpoint")).toBeVisible();
  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 1024, height: 768 },
    { width: 760, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await waitForAnimations(dialog);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);
  }
});

test("Editorial signals has no detectable accessibility violations at three desktop sizes", async ({
  page,
}) => {
  const project = await openProjectDialog(page);
  await project.getByRole("tab", { name: "Review" }).click();
  await project.getByRole("button", { name: "Editorial signals" }).click();
  await expect(project.getByRole("heading", { name: "Editorial signals" })).toBeVisible();
  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 1280, height: 800 },
    { width: 760, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await waitForAnimations(project);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);
  }
});

test("the Local draft panel has no detectable accessibility violations at three desktop sizes", async ({
  page,
}) => {
  const project = await openProjectDialog(page);
  await project.getByRole("tab", { name: "Review" }).click();
  await project.getByRole("button", { name: "Context preview" }).click();
  await expect(project.getByRole("heading", { name: "Local draft", exact: true })).toBeVisible();
  await expect(project.getByText("Local assistant is off.")).toBeVisible();
  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 1024, height: 768 },
    { width: 760, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await waitForAnimations(project);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);
  }
});

test("Advisory notes has no detectable accessibility violations at three desktop sizes", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.localStorage.setItem("coauthor.mock-stream-delay-ms", "0");
  });
  const project = await openProjectDialog(page);
  await project.getByRole("tab", { name: "Overview" }).click();
  await project.getByRole("button", { name: /Local assistant settings/ }).click();
  const settings = page.getByRole("dialog", { name: "Local assistant" });
  await settings.getByRole("checkbox", { name: "Turn on the local assistant" }).check();
  await settings.getByLabel("Local endpoint").fill("http://127.0.0.1:11434/v1/chat/completions");
  await settings.getByLabel("Model name").fill("qwen2.5:7b");
  await settings.getByRole("checkbox", { name: "Allow in this project" }).check();
  await settings.getByRole("button", { name: "Save settings" }).click();
  await expect(settings).toBeHidden();
  await project.getByRole("tab", { name: "Review" }).click();
  await project.getByRole("button", { name: "Context preview" }).click();
  await expect(project.getByRole("heading", { name: "Local draft", exact: true })).toBeVisible();
  await project.getByLabel("Draft template").selectOption("explore_creative_angles");
  await project.getByRole("button", { name: "Run local draft" }).click();
  await expect(project.getByRole("region", { name: "Local draft text" })).toContainText(
    "NOTE: Explore creative angles",
  );
  await project.getByRole("button", { name: "View advisory notes" }).click();
  await expect(project.getByRole("heading", { name: "Advisory notes", level: 3 })).toBeVisible();
  await expect(project.getByText("Dimension", { exact: true }).first()).toBeVisible();
  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 1280, height: 800 },
    { width: 760, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await waitForAnimations(project);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);
  }
});

test("the Keyboard shortcuts dialog has no detectable accessibility violations at three desktop sizes", async ({
  page,
}) => {
  const project = await openProjectDialog(page);
  await page.keyboard.press("Escape");
  await expect(project).toBeHidden();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.type("?");
  const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(dialog).toBeVisible();
  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 1280, height: 800 },
    { width: 760, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await waitForAnimations(dialog);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);
  }
});

test("the Context preview has no detectable accessibility violations at three desktop sizes", async ({
  page,
}) => {
  const project = await openProjectDialog(page);
  await project.getByRole("tab", { name: "Review" }).click();
  await project.getByRole("button", { name: "Context preview" }).click();
  await expect(project.getByRole("heading", { name: "Context preview" })).toBeVisible();
  await expect(project.getByText("No content leaves this device.")).toBeVisible();
  await expect(project.getByRole("heading", { name: "Size and budget" })).toBeVisible();
  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 1024, height: 768 },
    { width: 760, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await waitForAnimations(project);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);
  }
});

test("the Start here card, Terms, split dialog, and record search have no detectable accessibility violations", async ({
  page,
}) => {
  const project = await openProjectDialog(page);
  await project.getByRole("tab", { name: "Overview" }).click();
  await expect(project.getByRole("heading", { name: "A local writing workspace" })).toBeVisible();
  await waitForAnimations(project);
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
  ).toEqual([]);

  await project.getByRole("button", { name: "Terms" }).click();
  const terms = page.getByRole("dialog", { name: "Terms" });
  await expect(terms).toBeVisible();
  await waitForAnimations(terms);
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
  ).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(terms).toBeHidden();

  await project.getByRole("button", { name: "Split chapter…" }).click();
  const split = page.getByRole("dialog", { name: "Split chapter" });
  await expect(split).toBeVisible();
  await waitForAnimations(split);
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
  ).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(split).toBeHidden();

  await project.getByRole("button", { name: "Rename", exact: true }).click();
  const rename = page.getByRole("dialog", { name: "Rename project" });
  await expect(rename).toBeVisible();
  await waitForAnimations(rename);
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
  ).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(rename).toBeHidden();

  await page.keyboard.press("Escape");
  await expect(project).toBeHidden();

  await page.keyboard.press("Control+k");
  const palette = page.getByRole("dialog", { name: "Go to" });
  await palette.getByRole("combobox", { name: "Find a destination" }).fill("Saltmere");
  await expect(palette.getByRole("option", { name: /Saltmere/i }).first()).toBeVisible();
  await waitForAnimations(palette);
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
  ).toEqual([]);
});

test("the research tab, notes, sources, and dialogs have no detectable accessibility violations at three desktop sizes", async ({
  page,
}) => {
  const project = await openProjectDialog(page);
  await project.getByRole("tab", { name: "Research" }).click();
  await expect(project.getByRole("heading", { name: "Research" })).toBeVisible();
  await expect(project.getByRole("listitem", { name: /Research note:/ })).toBeVisible();

  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 1280, height: 800 },
    { width: 760, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await project.getByRole("button", { name: "Notes", exact: true }).click();
    await waitForAnimations(project);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);
    await project.getByRole("button", { name: "Sources", exact: true }).click();
    await expect(project.getByRole("heading", { name: "Research" })).toBeVisible();
    await waitForAnimations(project);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);
  }

  await page.setViewportSize({ width: 1440, height: 1000 });
  await project.getByRole("button", { name: "Notes", exact: true }).click();
  await project.getByRole("button", { name: "Add research note" }).click();
  const noteDialog = page.getByRole("dialog", { name: "Add research note" });
  await expect(noteDialog).toBeVisible();
  await waitForAnimations(noteDialog);
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
  ).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(noteDialog).toBeHidden();

  await project.getByRole("button", { name: "Sources", exact: true }).click();
  await project.getByRole("button", { name: "Add source" }).click();
  const sourceDialog = page.getByRole("dialog", { name: "Add source" });
  await expect(sourceDialog).toBeVisible();
  await waitForAnimations(sourceDialog);
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
  ).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(sourceDialog).toBeHidden();
});

test("the header PDF setup and Publication studio have no detectable accessibility violations", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await page.getByRole("button", { name: "Export project" }).click();
  const exportDialog = page.getByRole("dialog", { name: "Export the committed manuscript." });
  await expect(exportDialog).toBeVisible();
  await exportDialog.getByRole("radio", { name: /PDF/ }).check();
  await expect(exportDialog.getByText("Publication setup")).toBeVisible();
  await expect(exportDialog.getByText("No author set", { exact: false })).toBeVisible();
  await waitForAnimations(exportDialog);
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
  ).toEqual([]);

  await exportDialog.getByRole("button", { name: "Publication studio…" }).click();
  await expect(exportDialog).toBeHidden();
  const studio = page.getByRole("dialog", { name: "Prepare a readable edition." });
  await expect(studio).toBeVisible();
  await expect(studio.getByText(/3 chapters · .* words · about \d+ page/)).toBeVisible();
  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 760, height: 800 },
  ]) {
    await page.setViewportSize(viewport);
    await waitForAnimations(studio);
    expect(
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
    ).toEqual([]);
  }
});
