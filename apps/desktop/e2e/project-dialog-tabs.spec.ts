import { expect, openProjectDialog, test } from "./support/fixtures";

for (const viewport of [
  { width: 1440, height: 1000 },
  { width: 1280, height: 800 },
  { width: 760, height: 900 },
]) {
  test(`keeps project tabs in one row with a direct view picker at ${viewport.width}px`, async ({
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

    const picker = dialog.getByLabel("Jump to project view");
    await expect(picker).toBeVisible();
    await expect(picker).toHaveValue("project");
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

    const expectActiveTabInView = async (name: string) => {
      const tab = dialog.getByRole("tab", { name });
      await expect(tab).toHaveAttribute("aria-selected", "true");
      const box = await tab.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width);
    };

    await dialog.getByRole("tab", { name: "Review" }).click();
    await expect(picker).toHaveValue("review");
    const box = await dialog.getByRole("tab", { name: "Review" }).boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width);
    await dialog.getByRole("tab", { name: "Review" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(dialog.getByRole("tab", { name: "Continuity" })).toBeFocused();
    await expectActiveTabInView("Continuity");

    const tops = await dialog
      .getByRole("tab")
      .evaluateAll((tabs) => tabs.map((tab) => Math.round(tab.getBoundingClientRect().y)));
    expect(new Set(tops).size).toBe(1);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1),
    ).toBe(false);
  });
}
