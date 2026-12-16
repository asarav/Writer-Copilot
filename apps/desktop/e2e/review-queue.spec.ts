import { expect, openDemo, test } from "./support/fixtures";

test("reviews derived records from one queue and returns to it", async ({ page }) => {
  await openDemo(page);

  await page.getByRole("button", { name: "Open Scenes & events" }).click();
  const drawer = page.getByRole("dialog", { name: /Scenes & events/i });
  await drawer.getByRole("tab", { name: "Proposals" }).click();
  await drawer.getByRole("button", { name: "Scan chapters" }).click();
  await expect(drawer.getByText("Scene proposal").first()).toBeVisible();
  await drawer.getByRole("tab", { name: "Dialogue" }).click();
  await drawer.getByRole("button", { name: "Scan dialogue" }).click();
  await page.keyboard.press("Escape");
  await expect(drawer).not.toBeVisible();

  await page.getByRole("button", { name: "Project desk" }).click();
  const project = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await project.getByRole("tab", { name: "Review" }).click();
  await expect(project.getByRole("heading", { name: "Review queue" })).toBeVisible();
  await expect(project.getByRole("button", { name: "Open source" }).first()).toBeVisible();

  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 1280, height: 800 },
    { width: 760, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    const metrics = await project.evaluate((element) => {
      const box = element.getBoundingClientRect();
      const overflow = element.scrollWidth - element.clientWidth;
      const fonts = [...element.querySelectorAll("*")]
        .filter((node) => node.childElementCount === 0 && (node.textContent ?? "").trim())
        .map((node) => Number.parseFloat(getComputedStyle(node).fontSize));
      return {
        box: { left: box.left, right: box.right, top: box.top, bottom: box.bottom },
        overflow,
        minFont: Math.min(...fonts),
      };
    });
    expect(metrics.overflow).toBeLessThanOrEqual(1);
    expect(metrics.box.left).toBeGreaterThanOrEqual(0);
    expect(metrics.box.right).toBeLessThanOrEqual(viewport.width);
    expect(metrics.box.top).toBeGreaterThanOrEqual(0);
    expect(metrics.box.bottom).toBeLessThanOrEqual(viewport.height);
    expect(metrics.minFont).toBeGreaterThanOrEqual(10);
  }

  await page.setViewportSize({ width: 760, height: 900 });
  await project.getByRole("button", { name: "Scene proposal" }).click();
  await expect(project.getByText("Scene proposal", { exact: true }).first()).toBeVisible();
  await project.getByRole("button", { name: "Review", exact: true }).first().click();
  const review = page.getByRole("dialog", { name: "Review this scene." });
  await expect(review).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(review).not.toBeVisible();
  await expect(project).toBeVisible();

  await project
    .locator("article")
    .filter({ hasText: "Scene proposal" })
    .first()
    .getByRole("button", { name: "Open source" })
    .click();
  await expect(project).not.toBeVisible();
  await expect(page.getByText("Source opened.")).toBeVisible();
  await page.getByRole("button", { name: "Back to review" }).click();
  await expect(project).toBeVisible();
  await expect(project.getByRole("tab", { name: "Review" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
});
