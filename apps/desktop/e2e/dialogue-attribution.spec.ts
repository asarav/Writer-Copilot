import { createEntity, expect, openEntities, test } from "./support/fixtures";

const AUSTEN_QUOTE = "“My dear Mr. Bennet, have you heard that Netherfield Park is let at last?”";
const AUSTEN_FIRST_LINE = `Mrs. Bennet said to Mr. Bennet, ${AUSTEN_QUOTE}`;
const AUSTEN_SECOND_LINE = "“I have no idea,” Mr. Bennet replied.";

test("scans, reviews, corrects, rejects, and opens Austen dialogue sources", async ({ page }) => {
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

  const entities = await openEntities(page);
  await createEntity(page, entities, "Mrs. Bennet");
  await createEntity(page, entities, "Mr. Bennet");
  await entities.getByRole("button", { name: "Close dialog" }).click();

  const editor = page.locator(".tiptap");
  await editor.click();
  await editor.press("End");
  await page.keyboard.insertText(` ${AUSTEN_FIRST_LINE}`);
  await editor.press("Enter");
  await page.keyboard.insertText(AUSTEN_SECOND_LINE);
  await expect(page.getByRole("status")).toContainText(/Draft saved/, { timeout: 10_000 });
  await page.keyboard.press("Control+s");
  await expect(page.getByRole("status")).toContainText(/Revision 2 committed/, {
    timeout: 10_000,
  });

  await page.getByRole("button", { name: "Open scenes and events" }).click();
  const drawer = page.getByRole("dialog", { name: /Scenes & events/i });
  await drawer.getByRole("tab", { name: "Dialogue" }).click();
  await expect(drawer.getByText("No dialogue in this view.")).toBeVisible();
  await drawer.getByRole("button", { name: "Scan dialogue" }).click();
  const firstRow = drawer.locator("li").filter({ hasText: AUSTEN_QUOTE }).first();
  await expect(firstRow).toBeVisible();
  await expect(drawer.locator("li").filter({ hasText: "I have no idea" }).first()).toBeVisible();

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
  await firstRow.getByRole("button", { name: "Open source" }).click();
  await expect(drawer).not.toBeVisible();
  await expect
    .poll(async () => page.evaluate(() => window.getSelection()?.toString() ?? ""))
    .toBe(AUSTEN_QUOTE);
  await page.getByRole("button", { name: "Back to dialogue" }).click();
  const reopened = page.getByRole("dialog", { name: /Scenes & events/i });
  await expect(reopened.getByRole("tab", { name: "Dialogue" })).toHaveAttribute(
    "aria-selected",
    "true",
  );

  const reopenedFirst = reopened.locator("li").filter({ hasText: AUSTEN_QUOTE }).first();
  await reopenedFirst.getByRole("button", { name: "Review" }).click();
  const review = page.getByRole("dialog", { name: "Review this line of dialogue." });
  const reviewBox = await review.boundingBox();
  expect(reviewBox).not.toBeNull();
  expect(reviewBox!.y).toBeGreaterThanOrEqual(0);
  expect(reviewBox!.y + reviewBox!.height).toBeLessThanOrEqual(900);
  await expect(review.getByRole("radio", { name: /Mrs\. Bennet/ })).toBeChecked();
  const confirm = review.getByRole("button", { name: "Confirm speaker" });
  await expect(confirm).toBeVisible();
  const confirmBox = await confirm.boundingBox();
  expect(confirmBox).not.toBeNull();
  expect(confirmBox!.y + confirmBox!.height).toBeLessThanOrEqual(900);
  await confirm.click();
  await expect(review).toHaveCount(0);
  await expect(reopenedFirst.getByText("Mrs. Bennet → Mr. Bennet")).toBeVisible();

  await reopenedFirst.getByRole("button", { name: "Correct attribution" }).click();
  const correction = page.getByRole("dialog", { name: "Review this line of dialogue." });
  await correction
    .getByLabel("Or choose another active character")
    .selectOption({ label: "Mr. Bennet" });
  await correction.getByLabel(/Addressee/).selectOption({ label: "No addressee" });
  await correction.getByRole("button", { name: "Update review" }).click();
  await expect(correction).toHaveCount(0);
  await expect(reopenedFirst.getByText("Mr. Bennet", { exact: true })).toBeVisible();
  await expect(reopenedFirst.getByText(/Mr\. Bennet →/)).toHaveCount(0);

  const secondRow = reopened.locator("li").filter({ hasText: "I have no idea" }).first();
  await secondRow.getByRole("button", { name: "Review" }).click();
  const rejectDialog = page.getByRole("dialog", { name: "Review this line of dialogue." });
  await rejectDialog.getByRole("button", { name: "Reject" }).click();
  await expect(rejectDialog.getByText("Reject permanently?")).toBeVisible();
  await rejectDialog.getByRole("button", { name: "Reject permanently" }).click();
  await expect(rejectDialog).toHaveCount(0);
  await expect(secondRow.getByText("Rejected", { exact: true })).toBeVisible();

  expect(externalRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("rejects stale dialogue review and skips an archived chapter", async ({ page }) => {
  const entities = await openEntities(page);
  await createEntity(page, entities, "Mara");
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

  await page.getByRole("button", { name: "Open scenes and events" }).click();
  const drawer = page.getByRole("dialog", { name: /Scenes & events/i });
  await drawer.getByRole("tab", { name: "Dialogue" }).click();
  await drawer.getByRole("button", { name: "Scan dialogue" }).click();
  const row = drawer.locator("li").filter({ hasText: "Wait." }).first();
  await expect(row).toBeVisible();
  await drawer.getByRole("button", { name: "Close dialog" }).click();

  await editor.click();
  await editor.press("End");
  await page.keyboard.insertText(" A new sentence.");
  await expect(page.getByRole("status")).toContainText(/Draft saved/, { timeout: 10_000 });
  await page.keyboard.press("Control+s");
  await expect(page.getByRole("status")).toContainText(/Revision 3 committed/, {
    timeout: 10_000,
  });

  await page.getByRole("button", { name: "Open scenes and events" }).click();
  const reopened = page.getByRole("dialog", { name: /Scenes & events/i });
  await reopened.getByRole("tab", { name: "Dialogue" }).click();
  const staleRow = reopened.locator("li").filter({ hasText: "Wait." }).first();
  await staleRow.getByRole("button", { name: "Open source" }).click();
  await expect(page.getByText("The chapter changed since this source was found.")).toBeVisible();
  await staleRow.getByRole("button", { name: "Review" }).click();
  const review = page.getByRole("dialog", { name: "Review this line of dialogue." });
  await review.getByRole("radio", { name: /Mara/ }).check();
  await review.getByRole("button", { name: "Confirm speaker" }).click();
  await expect(review.getByRole("alert")).toContainText(/older revision/);
  await review.getByRole("button", { name: "Close dialog" }).click();
  await reopened.getByRole("button", { name: "Scan dialogue" }).click();
  const refreshed = reopened.locator("li").filter({ hasText: "Wait." }).first();
  await expect(refreshed).toContainText(/revision 3/i);
  await reopened.getByRole("button", { name: "Close dialog" }).click();

  await page.getByRole("button", { name: "Archive The Salt Road" }).click();
  const archiveDialog = page.getByRole("dialog");
  await archiveDialog.getByRole("button", { name: "Archive chapter" }).click();
  await page.getByRole("button", { name: "Open scenes and events" }).click();
  const archivedDrawer = page.getByRole("dialog", { name: /Scenes & events/i });
  await archivedDrawer.getByRole("tab", { name: "Dialogue" }).click();
  await archivedDrawer.getByRole("button", { name: "Scan dialogue" }).click();
  await expect(archivedDrawer.getByText("No dialogue in this view.")).toBeVisible();
  await archivedDrawer.getByRole("button", { name: /Show skipped sources/ }).click();
  await expect(archivedDrawer.getByText("1 archived chapter(s)")).toBeVisible();
});
