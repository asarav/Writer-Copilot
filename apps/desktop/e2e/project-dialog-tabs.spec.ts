import { expect, openProjectDialog, test } from "./support/fixtures";

for (const viewport of [
  { width: 1440, height: 1000 },
  { width: 1280, height: 800 },
  { width: 760, height: 900 },
]) {
  test(`keeps project tabs in one row with discoverable scroll controls at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    const dialog = await openProjectDialog(page);
    const tablist = dialog.getByRole("tablist", { name: "Project views" });
    await expect(tablist).toBeVisible();
    await expect(dialog.getByRole("tab")).toHaveCount(10);
    await expect(dialog.getByRole("tab")).toHaveText([
      "Project",
      "Narrative structure",
      "World rules",
      "Themes & tone",
      "Visuals",
      "Reveals",
      "Style profile",
      "Mentions",
      "Review",
      "Continuity",
    ]);

    const overflow = await tablist.evaluate((node) => node.scrollWidth - node.clientWidth);
    expect(overflow).toBeGreaterThan(1);
    const right = dialog.getByRole("button", { name: "Scroll project tabs right" });
    const left = dialog.getByRole("button", { name: "Scroll project tabs left" });
    await expect(right).toBeVisible();
    await expect(left).toBeDisabled();
    const before = await tablist.evaluate((node) => node.scrollLeft);
    await right.click();
    await expect.poll(() => tablist.evaluate((node) => node.scrollLeft)).toBeGreaterThan(before);
    await expect(left).toBeEnabled();
    await left.click();
    await expect.poll(() => tablist.evaluate((node) => node.scrollLeft)).toBe(0);

    await dialog.getByRole("tab", { name: "Continuity" }).click();
    await expect(dialog.getByRole("tab", { name: "Continuity" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    const selectedBox = await dialog.getByRole("tab", { name: "Continuity" }).boundingBox();
    expect(selectedBox).not.toBeNull();
    expect(selectedBox!.x).toBeGreaterThanOrEqual(0);
    expect(selectedBox!.x + selectedBox!.width).toBeLessThanOrEqual(viewport.width);
    const tops = await dialog
      .getByRole("tab")
      .evaluateAll((tabs) => tabs.map((tab) => Math.round(tab.getBoundingClientRect().y)));
    expect(new Set(tops).size).toBe(1);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1),
    ).toBe(false);
  });
}
