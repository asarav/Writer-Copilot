import { expect, openDemo, test } from "./support/fixtures";
import { openContinuity, seedContinuityFixtures } from "./support/continuity";

test("scans, filters, reviews, jumps to both sides, and keeps decisions across rescans", async ({
  page,
}) => {
  const externalRequests: string[] = [];
  const pageErrors: string[] = [];
  page.on("request", (request) => {
    const url = request.url();
    if (!url.startsWith("http://localhost:1420") && !url.startsWith("data:")) {
      externalRequests.push(url);
    }
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") pageErrors.push(message.text());
  });

  await page.setViewportSize({ width: 1440, height: 1000 });
  await openDemo(page);
  await seedContinuityFixtures(page);
  const dialog = await openContinuity(page);

  const continuityTab = dialog.getByRole("tab", { name: "Continuity" });
  await continuityTab.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(dialog.getByRole("tab", { name: "Review" })).toBeFocused();
  await page.keyboard.press("End");
  await expect(continuityTab).toBeFocused();
  await expect(continuityTab).toHaveAttribute("aria-selected", "true");
  await expect(dialog.getByRole("heading", { name: "Continuity analysis" })).toBeVisible();

  await expect(dialog.getByText("No findings in this view.")).toBeVisible();
  await dialog.getByRole("button", { name: "Scan continuity" }).click();
  await expect(dialog.getByRole("status")).toHaveText(
    "Scan complete: 2 new, 0 updated, 0 removed. 2 open findings.",
  );
  const factCard = dialog.getByRole("article").filter({ hasText: "Harbour Queen" });
  const eventCard = dialog.getByRole("article").filter({ hasText: "Market day" });
  await expect(factCard).toBeVisible();
  await expect(eventCard).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Open · 2" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Likely · 2" })).toBeVisible();

  await dialog.getByRole("button", { name: "Participant double booking", exact: true }).click();
  await expect(dialog.getByRole("article")).toHaveCount(1);
  await expect(dialog.getByRole("button", { name: "Open · 1" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Confirmed · 0" })).toBeVisible();
  await dialog.getByRole("button", { name: "Confirmed · 0" }).click();
  await expect(dialog.getByText("No findings in this view.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Open · 1" })).toBeVisible();
  await dialog.getByRole("button", { name: "All rules", exact: true }).click();
  await dialog.getByRole("button", { name: "Open · 2" }).click();
  await expect(dialog.getByRole("article")).toHaveCount(2);

  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 1280, height: 800 },
    { width: 760, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    const metrics = await dialog.evaluate((element) => {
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

    const tabs = dialog.getByRole("tab");
    await expect(tabs).toHaveCount(11);
    const tabOverflow = await dialog
      .getByRole("tablist", { name: "Project views" })
      .evaluate((node) => node.scrollWidth - node.clientWidth);
    expect(tabOverflow).toBeLessThanOrEqual(1);
    for (const name of [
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
    ]) {
      const tab = dialog.getByRole("tab", { name });
      await expect(tab).toBeVisible();
      const tabBox = await tab.boundingBox();
      expect(tabBox).not.toBeNull();
      expect(tabBox!.x).toBeGreaterThanOrEqual(0);
      expect(tabBox!.x + tabBox!.width).toBeLessThanOrEqual(viewport.width);
    }
  }

  await page.setViewportSize({ width: 760, height: 900 });
  await factCard
    .getByRole("region")
    .filter({ hasText: "Harbour Queen" })
    .getByRole("button", { name: "Open source" })
    .click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByText("Source opened.")).toBeVisible();
  await expect(page.getByLabel("Find in manuscript")).toHaveValue(
    "The tide went out at dawn and did not come back.",
  );
  await page.getByRole("button", { name: "Back to continuity" }).click();
  const afterFirstJump = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await expect(afterFirstJump.getByRole("tab", { name: "Continuity" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await afterFirstJump
    .getByRole("article")
    .filter({ hasText: "Harbour Queen" })
    .getByRole("region")
    .filter({ hasText: "Cliff Keeper" })
    .getByRole("button", { name: "Open source" })
    .click();
  await expect(afterFirstJump).not.toBeVisible();
  await expect(page.getByLabel("Find in manuscript")).toHaveValue(/^Mara found the boat/);
  await page.getByRole("button", { name: "Back to continuity" }).click();
  const returned = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await expect(returned.getByRole("tab", { name: "Continuity" })).toHaveAttribute(
    "aria-selected",
    "true",
  );

  await returned.getByRole("button", { name: "Close dialog" }).click();
  await expect(returned).not.toBeVisible();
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
  const staleFactCard = staleDialog.getByRole("article").filter({ hasText: "Harbour Queen" });
  await expect(staleFactCard.getByText(/Stale source\./).first()).toBeVisible();
  const staleJumpButtons = staleFactCard.getByRole("button", { name: "Open source" });
  await expect(staleJumpButtons).toHaveCount(2);
  for (const button of await staleJumpButtons.all()) {
    await expect(button).toBeDisabled();
  }

  await staleFactCard.getByRole("button", { name: "Review finding" }).click();
  const confirmDialog = page.getByRole("dialog", { name: "Review this finding" });
  await expect(confirmDialog).toBeVisible();
  const confirmBox = await confirmDialog.boundingBox();
  expect(confirmBox).not.toBeNull();
  expect(confirmBox!.y).toBeGreaterThanOrEqual(0);
  expect(confirmBox!.y + confirmBox!.height).toBeLessThanOrEqual(900);
  await confirmDialog.getByLabel(/Review note/).fill("Both titles cannot hold.");
  const confirmButton = confirmDialog.getByRole("button", { name: "Confirm finding" });
  const confirmButtonBox = await confirmButton.boundingBox();
  expect(confirmButtonBox).not.toBeNull();
  expect(confirmButtonBox!.y + confirmButtonBox!.height).toBeLessThanOrEqual(900);
  await confirmButton.click();
  await expect(confirmDialog).toHaveCount(0);
  await expect(staleDialog.getByRole("button", { name: "Confirmed · 1" })).toBeVisible();
  await expect(staleDialog.getByRole("button", { name: "Open · 1" })).toBeVisible();

  await staleDialog.getByRole("button", { name: "Open · 1" }).click();
  const dismissCard = staleDialog.getByRole("article").filter({ hasText: "Market day" });
  await expect(dismissCard).toBeVisible();
  await dismissCard.getByRole("button", { name: "Review finding" }).click();
  const dismissDialog = page.getByRole("dialog", { name: "Review this finding" });
  await dismissDialog.getByLabel(/Review note/).fill("Same person, two places.");
  await dismissDialog.getByRole("button", { name: "Dismiss finding" }).click();
  await expect(dismissDialog.getByRole("alert")).toContainText(
    "Dismissal is final and survives rescans.",
  );
  await dismissDialog.getByRole("button", { name: "Keep finding" }).click();
  await expect(dismissDialog.getByRole("alert")).toHaveCount(0);
  await dismissDialog.getByRole("button", { name: "Dismiss finding" }).click();
  await dismissDialog.getByRole("button", { name: "Dismiss permanently" }).click();
  await expect(dismissDialog).toHaveCount(0);
  await expect(staleDialog.getByRole("button", { name: "Dismissed · 1" })).toBeVisible();
  await expect(staleDialog.getByRole("button", { name: "Open · 0" })).toBeVisible();

  await staleDialog.getByRole("button", { name: "Scan continuity" }).click();
  await expect(staleDialog.getByRole("status")).toHaveText(
    "Scan complete: 0 new, 0 updated, 0 removed. 0 open findings.",
  );
  await staleDialog.getByRole("button", { name: "Dismissed · 1" }).click();
  await expect(staleDialog.getByRole("article").filter({ hasText: "Market day" })).toBeVisible();
  await expect(staleDialog.getByText("Dismissed", { exact: true }).first()).toBeVisible();

  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
