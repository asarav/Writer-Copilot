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
      "Overview",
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

    const expectActiveTabInView = async (name: string) => {
      const tab = dialog.getByRole("tab", { name });
      await expect(tab).toHaveAttribute("aria-selected", "true");
      const box = await tab.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width);
    };

    await dialog.getByRole("tab", { name: "Review" }).click();
    await expectActiveTabInView("Review");
    await dialog.getByRole("tab", { name: "Continuity" }).click();
    await expectActiveTabInView("Continuity");

    await page.keyboard.press("ArrowLeft");
    await expectActiveTabInView("Review");
    await expect(dialog.getByRole("tab", { name: "Review" })).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expectActiveTabInView("Continuity");
    await expect(dialog.getByRole("tab", { name: "Continuity" })).toBeFocused();
    const tops = await dialog
      .getByRole("tab")
      .evaluateAll((tabs) => tabs.map((tab) => Math.round(tab.getBoundingClientRect().y)));
    expect(new Set(tops).size).toBe(1);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1),
    ).toBe(false);
  });
}
