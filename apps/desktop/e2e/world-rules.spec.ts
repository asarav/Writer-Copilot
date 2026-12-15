import { expect, openProjectDialog, test } from "./support/fixtures";

test("authors, reviews, filters, supersedes, and archives world rules with exceptions and interpretations", async ({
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
  const dialog = await openProjectDialog(page);
  await dialog.getByRole("tab", { name: "World rules" }).click();
  expect(await dialog.getByRole("tab", { name: "World rules" }).getAttribute("aria-selected")).toBe(
    "true",
  );
  await expect(dialog.getByRole("heading", { name: "World rules" })).toBeVisible();
  await expect(dialog.getByText(/No world rules recorded yet/)).toBeVisible();

  await dialog.getByRole("button", { name: "Add rule" }).click();
  let ruleDialog = page.getByRole("dialog", { name: "Add a world rule." });
  await expect(ruleDialog).toBeVisible();
  await expect(ruleDialog.getByLabel("Title")).toBeFocused();
  const submit = ruleDialog.getByRole("button", { name: "Add rule" });
  await expect(submit).toBeDisabled();
  await ruleDialog.getByLabel("Title").fill("Tide law");
  await ruleDialog.getByLabel("Statement").fill("No boat enters the harbour after dusk.");
  await ruleDialog.getByLabel("Kind").selectOption("legal");
  await ruleDialog.getByLabel("Scope").selectOption("custom");
  await expect(submit).toBeDisabled();
  await ruleDialog.getByLabel("Custom scope").fill("inside the harbour walls");
  await ruleDialog.getByLabel("Certainty").selectOption("disputed");
  await expect(submit).toBeEnabled();
  await page.keyboard.press("Control+Enter");
  await expect(ruleDialog).toHaveCount(0);

  const card = dialog.getByRole("listitem", { name: "World rule: Tide law" });
  await expect(card).toBeVisible();
  await expect(card.getByText("Legal", { exact: true })).toBeVisible();
  await expect(card.getByText("Scope · inside the harbour walls")).toBeVisible();
  await expect(card.getByText("Disputed", { exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "All · 1" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await dialog.getByRole("button", { name: "Rejected · 0" }).click();
  await expect(dialog.getByText("No rules match this filter.")).toBeVisible();
  await dialog.getByRole("button", { name: "Show all statuses" }).click();

  await card.getByRole("button", { name: "Confirm" }).click();
  await expect(card.getByText("Confirmed", { exact: true })).toBeVisible();

  await card.getByRole("button", { name: "Edit" }).click();
  ruleDialog = page.getByRole("dialog", { name: "Edit world rule." });
  await expect(ruleDialog.getByLabel("Title")).toBeFocused();
  await ruleDialog.getByLabel("Title").fill("Discarded title");
  await ruleDialog.getByRole("button", { name: "Cancel" }).click();
  await expect(ruleDialog).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Edit" })).toBeFocused();
  await expect(card.getByText("Tide law")).toBeVisible();

  await card.getByRole("button", { name: "Edit" }).click();
  ruleDialog = page.getByRole("dialog", { name: "Edit world rule." });
  await expect(ruleDialog.getByLabel("Title")).toBeFocused();
  await ruleDialog.getByLabel("Title").fill("Tide law revised");
  await ruleDialog.getByRole("button", { name: "Save rule" }).click();
  await expect(ruleDialog).toHaveCount(0);
  const revisedCard = dialog.getByRole("listitem", { name: "World rule: Tide law revised" });
  await expect(revisedCard).toBeVisible();
  await expect(revisedCard.getByText("Unreviewed", { exact: true })).toBeVisible();

  await revisedCard.getByRole("button", { name: "Add exception" }).click();
  ruleDialog = page.getByRole("dialog", { name: "Add rule exception." });
  await expect(ruleDialog.getByLabel("Description")).toBeFocused();
  await ruleDialog.getByLabel("Description").fill("Storm emergency passage.");
  await page.keyboard.press("Control+Enter");
  await expect(ruleDialog).toHaveCount(0);
  await expect(revisedCard.getByText("Storm emergency passage.")).toBeVisible();
  await revisedCard.getByRole("button", { name: "Edit exception" }).click();
  ruleDialog = page.getByRole("dialog", { name: "Edit rule exception." });
  await ruleDialog.getByLabel("Description").fill("Storm passage only.");
  await ruleDialog.getByRole("button", { name: "Save exception" }).click();
  await expect(ruleDialog).toHaveCount(0);
  await expect(revisedCard.getByText("Storm passage only.")).toBeVisible();
  await revisedCard.getByRole("button", { name: "Archive exception" }).click();
  const archiveException = page.getByRole("dialog", { name: "Archive this exception?" });
  await archiveException.getByRole("button", { name: "Archive entry" }).click();
  await expect(revisedCard.getByText("Storm passage only.")).toHaveCount(0);

  await revisedCard.getByRole("button", { name: "Add interpretation" }).click();
  ruleDialog = page.getByRole("dialog", { name: "Add interpretation." });
  await expect(ruleDialog.getByLabel("Label")).toBeFocused();
  await ruleDialog.getByLabel("Label").fill("Wartime reading");
  await ruleDialog.getByLabel("Interpretation").fill("Only during declared war.");
  await ruleDialog.getByLabel("Certainty").selectOption("possible");
  await ruleDialog.getByRole("button", { name: "Add interpretation" }).click();
  await expect(ruleDialog).toHaveCount(0);
  await expect(revisedCard.getByText("Wartime reading")).toBeVisible();
  await revisedCard.getByRole("button", { name: "Edit interpretation" }).click();
  ruleDialog = page.getByRole("dialog", { name: "Edit interpretation." });
  await ruleDialog.getByLabel("Label").fill("Wartime rule");
  await ruleDialog.getByRole("button", { name: "Save interpretation" }).click();
  await expect(ruleDialog).toHaveCount(0);
  await expect(revisedCard.getByText("Wartime rule")).toBeVisible();

  await revisedCard.getByRole("button", { name: "Attach" }).click();
  const evidenceDialog = page.getByRole("dialog", { name: "Attach evidence." });
  await evidenceDialog.getByRole("button", { name: "Attach evidence" }).click();
  await expect(evidenceDialog).toHaveCount(0);
  await expect(revisedCard.getByText(/The tide went out at dawn/)).toBeVisible();
  await revisedCard.getByRole("button", { name: "Remove evidence from The Salt Road" }).click();
  await expect(revisedCard.getByText(/The tide went out at dawn/)).toHaveCount(0);

  await revisedCard.getByRole("button", { name: "Supersede" }).click();
  const supersede = page.getByRole("dialog", { name: "Supersede this world rule?" });
  await supersede.getByRole("button", { name: "Supersede rule" }).click();
  await expect(revisedCard.getByText("Superseded", { exact: true })).toBeVisible();
  await expect(revisedCard.getByText("Superseded rules are read-only.")).toBeVisible();
  await expect(revisedCard.getByRole("button", { name: "Edit" })).toHaveCount(0);
  await expect(revisedCard.getByRole("button", { name: "Add exception" })).toHaveCount(0);

  await page.setViewportSize({ width: 760, height: 900 });
  await dialog.getByRole("button", { name: "Add rule" }).click();
  ruleDialog = page.getByRole("dialog", { name: "Add a world rule." });
  await expect(ruleDialog).toBeVisible();
  await ruleDialog.getByLabel("Title").fill("Temporary rule");
  await ruleDialog.getByLabel("Statement").fill("Temporary statement.");
  await page.keyboard.press("Control+Enter");
  await expect(ruleDialog).toHaveCount(0);
  const tempCard = dialog.getByRole("listitem", { name: "World rule: Temporary rule" });
  await expect(tempCard).toBeVisible();
  await tempCard.getByRole("button", { name: "Archive" }).click();
  const archive = page.getByRole("dialog", { name: "Archive this world rule?" });
  await archive.getByRole("button", { name: "Archive rule" }).click();
  await expect(dialog.getByText("Temporary rule")).toHaveCount(0);
  await expect(dialog.getByText("Tide law revised")).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  );
  expect(overflow).toBe(false);
  expect(await page.locator("[data-sonner-toast]").count()).toBe(0);
  expect(externalRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("keeps the status filter sticky and fits long rule dialogs at 800px height", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const dialog = await openProjectDialog(page);
  await dialog.getByRole("tab", { name: "World rules" }).click();
  await dialog.getByRole("button", { name: "Add rule" }).click();
  const ruleDialog = page.getByRole("dialog", { name: "Add a world rule." });
  await expect(ruleDialog).toBeVisible();
  const box = await ruleDialog.boundingBox();
  if (!box) throw new Error("The rule dialog should have a bounding box.");
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(800);
  expect(await ruleDialog.evaluate((node) => getComputedStyle(node).overflowY)).toBe("auto");
  await ruleDialog.getByLabel("Title").fill("Sticky tide law");
  await ruleDialog.getByLabel("Statement").fill("No boat enters the harbour after dusk.");
  await ruleDialog.getByRole("button", { name: "Add rule" }).click();
  await expect(ruleDialog).toHaveCount(0);

  const filterBar = dialog.getByRole("group", { name: "Filter world rules by status" });
  await expect(filterBar).toBeVisible();
  expect(await filterBar.evaluate((node) => getComputedStyle(node).position)).toBe("sticky");
  const card = dialog.getByRole("listitem", { name: "World rule: Sticky tide law" });
  await card.getByRole("button", { name: "Add exception" }).click();
  const exceptionDialog = page.getByRole("dialog", { name: "Add rule exception." });
  await exceptionDialog.getByLabel("Description").fill("Storm emergency passage.");
  await exceptionDialog.getByRole("button", { name: "Add exception" }).click();
  await expect(exceptionDialog).toHaveCount(0);
  await expect(filterBar).toBeVisible();
  const filterBox = await filterBar.boundingBox();
  const dialogBox = await dialog.boundingBox();
  expect(filterBox).not.toBeNull();
  expect(dialogBox).not.toBeNull();
  expect(filterBox!.y).toBeGreaterThanOrEqual(dialogBox!.y);
  expect(filterBox!.y + filterBox!.height).toBeLessThanOrEqual(800);
});
