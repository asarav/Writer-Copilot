import { expect, test } from "./support/fixtures";

test("scans, reviews, confirms, rejects, and opens proposal sources", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await page.getByRole("button", { name: "Open scenes and events" }).click();
  const drawer = page.getByRole("dialog", { name: /Scenes & events/i });

  await drawer.getByRole("tab", { name: "Proposals" }).click();
  await expect(drawer.getByText("No proposals in this view.")).toBeVisible();
  await drawer.getByRole("button", { name: "Scan chapters" }).click();
  await expect(drawer.getByText("Scene proposal").first()).toBeVisible();

  await drawer.getByRole("button", { name: "Open source" }).first().click();
  await expect(drawer).not.toBeVisible();

  await page.getByRole("button", { name: "Open scenes and events" }).click();
  const reopened = page.getByRole("dialog", { name: /Scenes & events/i });
  await reopened.getByRole("tab", { name: "Proposals" }).click();
  await reopened.getByRole("button", { name: "Review", exact: true }).first().click();
  const review = page.getByRole("dialog", { name: "Review this scene." });
  await expect(review.getByText(/no section marker/)).toBeVisible();
  const title = review.getByLabel("Title");
  await title.fill("A reviewed opening");
  await review.getByRole("button", { name: "Confirm and create" }).click();
  await expect(reopened.getByRole("heading", { name: "A reviewed opening" })).toBeVisible();

  await reopened.getByRole("tab", { name: "Proposals" }).click();
  await reopened.getByRole("button", { name: "Review", exact: true }).first().click();
  const rejectReview = page.getByRole("dialog", { name: "Review this scene." });
  await rejectReview.getByRole("button", { name: "Reject" }).click();
  await expect(rejectReview.getByText("Reject permanently?")).toBeVisible();
  await rejectReview.getByRole("button", { name: "Keep proposal" }).click();
  await expect(rejectReview.getByText("Reject permanently?")).not.toBeVisible();
  await rejectReview.getByRole("button", { name: "Reject" }).click();
  await rejectReview.getByRole("button", { name: "Reject permanently" }).click();
  await expect(rejectReview).not.toBeVisible();
});

test("opens an event proposal at the exact sentence", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  const editor = page.locator(".tiptap");
  await editor.click();
  await editor.press("End");
  await page.keyboard.type(" On the third day, Mara returned to the harbour.");
  await expect(page.getByRole("status")).toContainText(/Draft saved/, { timeout: 10_000 });
  await page.keyboard.press("Control+s");
  await expect(page.getByRole("status")).toContainText(/Revision 2 committed/, {
    timeout: 10_000,
  });

  await page.getByRole("button", { name: "Open scenes and events" }).click();
  const drawer = page.getByRole("dialog", { name: /Scenes & events/i });
  await drawer.getByRole("tab", { name: "Proposals" }).click();
  await drawer.getByRole("button", { name: "Scan chapters" }).click();
  const eventCard = drawer.locator("li").filter({ hasText: "Event proposal" }).first();
  await expect(eventCard).toBeVisible();
  await eventCard.getByRole("button", { name: "Open source" }).click();
  await expect(drawer).not.toBeVisible();
  await expect
    .poll(async () => page.evaluate(() => window.getSelection()?.toString() ?? ""))
    .toBe("On the third day, Mara returned to the harbour.");
  await page.getByRole("button", { name: "Back to proposals" }).click();
  await expect(
    page.getByRole("dialog", { name: /Scenes & events/i }).getByRole("tab", { name: "Proposals" }),
  ).toHaveAttribute("aria-selected", "true");
});

test("the proposals queue fits every reviewed window size", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await page.getByRole("button", { name: "Open scenes and events" }).click();
  const drawer = page.getByRole("dialog", { name: /Scenes & events/i });
  await drawer.getByRole("tab", { name: "Proposals" }).click();
  await drawer.getByRole("button", { name: "Scan chapters" }).click();
  await expect(drawer.getByText("Scene proposal").first()).toBeVisible();

  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 1280, height: 800 },
    { width: 760, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    const metrics = await drawer.evaluate((element) => {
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
  await drawer.getByRole("button", { name: "Review", exact: true }).first().click();
  const review = page.getByRole("dialog", { name: "Review this scene." });
  const reviewBox = await review.boundingBox();
  expect(reviewBox).not.toBeNull();
  expect(reviewBox!.y).toBeGreaterThanOrEqual(0);
  expect(reviewBox!.y + reviewBox!.height).toBeLessThanOrEqual(900);
  await review.getByLabel("Summary").fill("Long summary ".repeat(300));
  const confirm = review.getByRole("button", { name: "Confirm and create" });
  await expect(confirm).toBeVisible();
  const confirmBox = await confirm.boundingBox();
  expect(confirmBox).not.toBeNull();
  expect(confirmBox!.y + confirmBox!.height).toBeLessThanOrEqual(900);
});
