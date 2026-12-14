import { expect, openProjectDialog, test } from "./support/fixtures";

test("saves the style profile and reopens it without an external request", async ({ page }) => {
  const externalRequests: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (
      (url.protocol === "http:" || url.protocol === "https:") &&
      url.hostname !== "127.0.0.1" &&
      url.hostname !== "localhost"
    ) {
      externalRequests.push(request.url());
    }
  });

  await page.setViewportSize({ width: 1440, height: 1000 });
  const dialog = await openProjectDialog(page);
  const widths: number[] = [];
  for (const tab of ["Project", "Narrative structure", "Style profile"]) {
    await dialog.getByRole("tab", { name: tab }).click();
    await page.waitForTimeout(200);
    const shell = await dialog.boundingBox();
    expect(shell).not.toBeNull();
    if (shell) widths.push(Math.round(shell.width));
  }
  expect(new Set(widths).size).toBe(1);

  await expect(dialog.getByText("No style profile yet")).toBeVisible();
  await dialog.getByRole("button", { name: "Create style profile" }).click();
  const saveProfile = dialog.getByRole("button", { name: "Save profile" });
  await expect(saveProfile).toBeInViewport();

  await dialog.getByLabel("Audience").fill("Adult");
  await dialog.getByLabel("Genres").fill("Fantasy, Mystery");
  await dialog.getByLabel("Point of view").selectOption("third_limited");
  await dialog.getByLabel("Tense").selectOption("past");
  await dialog.getByLabel("Narrative distance").selectOption("close");
  await dialog.getByLabel("Voice notes").fill("Dry, precise, and quietly warm.");
  await dialog.getByLabel("Style preferences").fill("Concrete verbs. Short paragraphs in action.");
  await dialog.getByLabel("Avoid list").fill("Purple prose.");
  await dialog.getByLabel("Content boundaries").fill("No on-page torture.");
  await saveProfile.click();
  await expect(dialog.getByText("Saved", { exact: true })).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 10_000 });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForTimeout(200);
  const box = await dialog.boundingBox();
  expect(box).not.toBeNull();
  if (!box) throw new Error("Style dialog has no box");
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(800);
  await expect(saveProfile).toBeInViewport();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await dialog.getByRole("heading", { name: "Intended style" }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/style-profile-1440.png", fullPage: true });

  await page.setViewportSize({ width: 760, height: 900 });
  await page.waitForTimeout(200);
  await expect(saveProfile).toBeInViewport();
  await page.screenshot({ path: "test-results/style-profile-760.png", fullPage: true });

  await dialog.getByRole("button", { name: "Keep writing" }).click();
  await expect(page.getByRole("button", { name: "Project health and settings" })).toBeFocused();
  await page.getByRole("button", { name: "Project health and settings" }).click();
  const reopened = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await expect(reopened.getByRole("tab", { name: "Style profile" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(reopened.getByLabel("Audience")).toHaveValue("Adult");
  await expect(reopened.getByLabel("Genres")).toHaveValue("Fantasy, Mystery");
  await expect(reopened.getByLabel("Point of view")).toHaveValue("third_limited");
  await expect(reopened.getByLabel("Tense")).toHaveValue("past");
  await expect(reopened.getByLabel("Narrative distance")).toHaveValue("close");
  await expect(reopened.getByLabel("Voice notes")).toHaveValue("Dry, precise, and quietly warm.");
  await expect(reopened.getByLabel("Content boundaries")).toHaveValue("No on-page torture.");
  expect(externalRequests).toEqual([]);
});
