import { createEntity, expect, openEntities, test } from "./support/fixtures";

test("scans, confirms, rejects, jumps to the source, and returns to mentions", async ({ page }) => {
  const externalRequests: string[] = [];
  page.on("request", (request) => {
    const url = request.url();
    if (!url.startsWith("http://localhost:1420") && !url.startsWith("data:")) {
      externalRequests.push(url);
    }
  });

  const drawer = await openEntities(page);
  await createEntity(page, drawer, "Mara");
  await drawer.getByRole("button", { name: "Close dialog" }).click();

  await page.getByRole("button", { name: "Project health and settings" }).click();
  const dialog = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("tab", { name: "Mentions" }).click();
  await expect(dialog.getByText("No mentions yet.")).toBeVisible();
  await dialog.getByRole("button", { name: "Scan project" }).click();
  await expect(dialog.getByText("2 mentions")).toBeVisible();

  await dialog.getByRole("button", { name: "Review" }).first().click();
  const review = page.getByRole("dialog", { name: /Review “Mara”/ });
  await expect(review.getByRole("radio", { name: /Mara/ })).toBeChecked();
  await review.getByRole("button", { name: "Confirm entity" }).click();
  await expect(review).toHaveCount(0);

  await dialog.getByRole("button", { name: /^Confirmed/ }).click();
  await expect(dialog.getByText(/1 mention/)).toBeVisible();
  await dialog.getByRole("button", { name: "Open source for Mara" }).click();
  await expect(page.getByText("Source opened.")).toBeVisible();
  await expect(page.locator(".tiptap")).toContainText("Mara");
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe("Mara");

  await page.getByRole("button", { name: "Back to mentions" }).click();
  const reopened = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await expect(reopened.getByRole("tab", { name: "Mentions" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(reopened.getByRole("button", { name: /^Confirmed/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await reopened.getByRole("button", { name: /^All/ }).click();
  await reopened.getByRole("button", { name: "Review" }).first().click();
  const secondReview = page.getByRole("dialog", { name: /Review “Mara”/ });
  await secondReview.getByRole("button", { name: "Reject mention" }).click();
  await expect(secondReview.getByRole("alert")).toContainText("Rejection is final");
  await secondReview.getByRole("button", { name: "Reject permanently" }).click();
  await expect(reopened.getByText("Rejected", { exact: true }).first()).toBeVisible();

  expect(externalRequests).toEqual([]);
});
