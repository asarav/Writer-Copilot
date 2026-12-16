import { expect, openDemo, test } from "./support/fixtures";

test("Escape closes only the nested review dialog and restores focus inside the Project dialog", async ({
  page,
}) => {
  await openDemo(page);

  await page.getByRole("button", { name: "Open scenes and events" }).click();
  const drawer = page.getByRole("dialog", { name: /Scenes & events/i });
  await drawer.getByRole("tab", { name: "Proposals" }).click();
  await drawer.getByRole("button", { name: "Scan chapters" }).click();
  await expect(drawer.getByText("Scene proposal").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).not.toBeVisible();

  await page.getByRole("button", { name: "Project health and settings" }).click();
  const project = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await project.getByRole("tab", { name: "Review" }).click();
  const reviewButton = project.getByRole("button", { name: "Review", exact: true }).first();
  await expect(reviewButton).toBeVisible();
  await reviewButton.focus();
  await reviewButton.click();

  const review = page.getByRole("dialog", { name: "Review this scene." });
  await expect(review).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(review).not.toBeVisible();
  await expect(project).toBeVisible();
  await expect(project.getByRole("tab", { name: "Review" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(reviewButton).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(project).not.toBeVisible();
  await expect(page.getByRole("button", { name: "Project health and settings" })).toBeFocused();
});

test("Escape closes only the topmost reusable nested dialog", async ({ page }) => {
  await openDemo(page);

  await page.getByRole("button", { name: "Open story entities" }).click();
  const entities = page.getByRole("dialog", { name: "Entities" });
  const newEntity = entities.getByRole("button", { name: "New entity" });
  await newEntity.focus();
  await newEntity.click();
  const entityDialog = page.getByRole("dialog", { name: /Name a new entity/i });
  await expect(entityDialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(entityDialog).not.toBeVisible();
  await expect(entities).toBeVisible();
  await expect(newEntity).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(entities).not.toBeVisible();

  await page.getByRole("button", { name: "Open scenes and events" }).click();
  const scenes = page.getByRole("dialog", { name: /Scenes & events/i });
  const newScene = scenes.getByRole("button", { name: "New scene" });
  await expect(newScene).toBeVisible();
  await newScene.focus();
  await newScene.click();
  const sceneDialog = page.getByRole("dialog", { name: "Mark a new scene." });
  await expect(sceneDialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sceneDialog).not.toBeVisible();
  await expect(scenes).toBeVisible();
  await expect(newScene).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(scenes).not.toBeVisible();

  await page.getByRole("button", { name: "Project health and settings" }).click();
  const project = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await project.getByRole("tab", { name: "Narrative structure" }).click();
  await project.getByRole("button", { name: "Frames & timelines" }).click();
  const addRoot = project.getByRole("button", { name: "Add root frame" });
  await addRoot.focus();
  await addRoot.click();
  const frameDialog = page.getByRole("dialog", { name: "Add a frame." });
  await expect(frameDialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(frameDialog).not.toBeVisible();
  await expect(project).toBeVisible();
  await expect(addRoot).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(project).not.toBeVisible();
});
