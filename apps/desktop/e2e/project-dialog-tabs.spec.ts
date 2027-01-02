import { expect, openProjectDialog, test } from "./support/fixtures";

for (const viewport of [
  { width: 1440, height: 1000 },
  { width: 1280, height: 800 },
  { width: 760, height: 900 },
]) {
  test(`fits all project tabs without horizontal scrolling at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    const dialog = await openProjectDialog(page);
    const tablist = dialog.getByRole("tablist", { name: "Project views" });
    await expect(tablist).toBeVisible();
    await expect(dialog.getByRole("tab")).toHaveCount(11);
    await expect(dialog.getByRole("tab")).toHaveText([
      "Overview",
      "Narrative structure",
      "World rules",
      "Themes & tone",
      "Research",
      "Visuals",
      "Reveals",
      "Style profile",
      "Mentions",
      "Review",
      "Continuity",
    ]);

    const picker = dialog.getByLabel("Jump to project view");
    await expect(picker).toBeVisible();
    await expect(picker).toHaveValue("project");
    await expect(dialog.getByRole("tab", { name: "Overview" })).toBeFocused();
    const pickerBox = await picker.boundingBox();
    const tablistBox = await tablist.boundingBox();
    expect(pickerBox).not.toBeNull();
    expect(tablistBox).not.toBeNull();
    expect(pickerBox!.y + pickerBox!.height).toBeLessThanOrEqual(tablistBox!.y + 1);
    await picker.selectOption("review");
    await expect(dialog.getByRole("tab", { name: "Review" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(dialog.getByRole("heading", { name: "Review queue" })).toBeVisible();
    await picker.selectOption("continuity");
    await expect(dialog.getByRole("tab", { name: "Continuity" })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    const metrics = await tablist.evaluate((node) => {
      const box = node.getBoundingClientRect();
      const tabs = Array.from(node.querySelectorAll<HTMLElement>('[role="tab"]')).map((tab) => {
        const rect = tab.getBoundingClientRect();
        return {
          text: tab.textContent,
          left: rect.left,
          right: rect.right,
          top: rect.top,
          bottom: rect.bottom,
          width: rect.width,
          height: rect.height,
        };
      });
      return {
        clientWidth: node.clientWidth,
        scrollWidth: node.scrollWidth,
        box: { left: box.left, right: box.right, top: box.top, bottom: box.bottom },
        tabs,
      };
    });
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
    for (const tab of metrics.tabs) {
      expect(tab.width).toBeGreaterThan(0);
      expect(tab.height).toBeGreaterThan(0);
      expect(tab.left).toBeGreaterThanOrEqual(metrics.box.left - 1);
      expect(tab.right).toBeLessThanOrEqual(metrics.box.right + 1);
      expect(tab.top).toBeGreaterThanOrEqual(metrics.box.top - 1);
      expect(tab.bottom).toBeLessThanOrEqual(metrics.box.bottom + 1);
      expect(tab.left).toBeGreaterThanOrEqual(0);
      expect(tab.right).toBeLessThanOrEqual(viewport.width);
    }

    await dialog.getByRole("tab", { name: "Review" }).click();
    await expect(picker).toHaveValue("review");
    await dialog.getByRole("tab", { name: "Review" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(dialog.getByRole("tab", { name: "Continuity" })).toBeFocused();
    await expect(dialog.getByRole("tab", { name: "Continuity" })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    expect(
      await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1),
    ).toBe(false);
  });
}
