import { expect, openProjectDialog, test } from "./support/fixtures";

test("shows read-only canon overview, filters items, opens the record surface, and returns from a source jump", async ({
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
  let projectDialog = await openProjectDialog(page);
  await projectDialog.getByRole("tab", { name: "Themes & tone" }).click();
  await projectDialog.getByRole("button", { name: "Add meaning" }).click();
  const meaningDialog = page.getByRole("dialog", { name: "Add a meaning record." });
  await meaningDialog.getByLabel("Title").fill("Homecoming");
  await meaningDialog.getByLabel("Statement").fill("Return changes what home means.");
  await expect(meaningDialog.getByRole("button", { name: "Add meaning" })).toBeEnabled();
  await page.keyboard.press("Control+Enter");
  await expect(meaningDialog).toHaveCount(0);
  const card = projectDialog.getByRole("listitem", { name: "Meaning record: Homecoming" });
  await card.getByRole("button", { name: "Attach" }).click();
  const evidenceDialog = page.getByRole("dialog", { name: "Attach evidence." });
  await evidenceDialog.getByRole("button", { name: "Attach evidence" }).click();
  await expect(evidenceDialog).toHaveCount(0);
  await expect(card.getByText(/The tide went out at dawn/)).toBeVisible();
  await projectDialog.getByRole("button", { name: "Close dialog" }).click();
  await expect(projectDialog).toHaveCount(0);

  await page.getByRole("button", { name: "Project desk" }).click();
  projectDialog = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await expect(projectDialog).toBeVisible();
  await projectDialog.getByRole("tab", { name: "Review" }).click();
  await projectDialog.getByRole("button", { name: "Canon overview" }).click();
  await expect(projectDialog.getByRole("heading", { name: "Canon overview" })).toBeVisible();
  const issueFilters = projectDialog.getByRole("group", { name: "Filter canon items by issue" });
  await expect(issueFilters.getByRole("button", { name: /^Unreviewed · [1-9]/ })).toBeVisible();
  const canonItem = projectDialog.getByRole("listitem", { name: "Canon item: Homecoming" });
  await expect(canonItem).toBeVisible();
  await expect(canonItem.getByText("Unreviewed", { exact: true })).toBeVisible();
  await expect(canonItem.getByText("1 source passage attached.")).toBeVisible();
  await expect(projectDialog.getByRole("group", { name: "Meaning records" })).toBeVisible();

  await issueFilters.getByRole("button", { name: /^Unreviewed · [1-9]/ }).click();
  await expect(canonItem).toBeVisible();
  await issueFilters.getByRole("button", { name: /^All issues · [1-9]/ }).click();
  await projectDialog.getByLabel("Category").selectOption("continuity");
  await expect(projectDialog.getByText("No canon items match these filters.")).toBeVisible();
  await projectDialog.getByRole("button", { name: "Reset filters" }).click();
  await expect(canonItem).toBeVisible();

  await canonItem.getByRole("button", { name: "Open Themes & tone" }).click();
  await expect(projectDialog.getByRole("tab", { name: "Themes & tone" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(projectDialog.getByRole("heading", { name: "Themes & tone" })).toBeVisible();
  await projectDialog.getByRole("tab", { name: "Review" }).click();
  await projectDialog.getByRole("button", { name: "Canon overview" }).click();
  await expect(projectDialog.getByRole("heading", { name: "Canon overview" })).toBeVisible();

  const reopenItem = projectDialog.getByRole("listitem", { name: "Canon item: Homecoming" });
  await reopenItem.getByRole("button", { name: "Open source" }).click();
  await expect(page.getByText("Source opened.")).toBeVisible();
  await expect(page.getByText(/The tide went out at dawn/).first()).toBeVisible();
  await page.getByRole("button", { name: "Back to canon" }).click();
  await expect(projectDialog).toBeVisible();
  await expect(projectDialog.getByRole("heading", { name: "Canon overview" })).toBeVisible();
  await expect(
    projectDialog.getByRole("listitem", { name: "Canon item: Homecoming" }),
  ).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  );
  expect(overflow).toBe(false);
  expect(externalRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});
