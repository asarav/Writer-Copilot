import { expect, openProjectDialog, test } from "./support/fixtures";

test("authors, filters, targets, reviews, supersedes, and archives meaning records", async ({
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
  const projectDialog = await openProjectDialog(page);
  await projectDialog.getByRole("tab", { name: "Themes & tone" }).click();
  expect(
    await projectDialog.getByRole("tab", { name: "Themes & tone" }).getAttribute("aria-selected"),
  ).toBe("true");
  await expect(projectDialog.getByRole("heading", { name: "Themes & tone" })).toBeVisible();
  await expect(projectDialog.getByText(/No meaning records yet/)).toBeVisible();

  await projectDialog.getByRole("button", { name: "Add meaning" }).click();
  let meaningDialog = page.getByRole("dialog", { name: "Add a meaning record." });
  await expect(meaningDialog).toBeVisible();
  await expect(meaningDialog.getByLabel("Title")).toBeFocused();
  const submit = meaningDialog.getByRole("button", { name: "Add meaning" });
  await expect(submit).toBeDisabled();
  await meaningDialog.getByLabel("Title").fill("Homecoming");
  await meaningDialog.getByLabel("Statement").fill("Return changes what home means.");
  await meaningDialog.getByLabel("Kind").selectOption("motif");
  await meaningDialog.getByLabel("Certainty").selectOption("possible");
  await meaningDialog.getByLabel("Labels (optional)").fill("identity, exile");
  await expect(meaningDialog.getByLabel("Frame")).toBeEnabled();

  await meaningDialog.getByLabel("Link chapters, scenes, and events").fill("no-such-target-zzz");
  await expect(meaningDialog.getByText("No active targets match this filter.")).toBeVisible();
  await meaningDialog.getByLabel("Link chapters, scenes, and events").fill("");
  await meaningDialog.getByRole("group", { name: "Chapters" }).getByRole("button").first().click();
  await meaningDialog.getByRole("group", { name: "Scenes" }).getByRole("button").first().click();
  await meaningDialog.getByRole("group", { name: "Events" }).getByRole("button").first().click();
  const selectedTargets = meaningDialog.getByRole("list", { name: "Selected targets" });
  await expect(selectedTargets.getByText(/^Chapter · /)).toBeVisible();
  await expect(selectedTargets.getByText(/^Scene · /)).toBeVisible();
  await expect(selectedTargets.getByText(/^Event · /)).toBeVisible();

  await expect(submit).toBeEnabled();
  await page.keyboard.press("Control+Enter");
  await expect(meaningDialog).toHaveCount(0);

  let card = projectDialog.getByRole("listitem", { name: "Meaning record: Homecoming" });
  await expect(card).toBeVisible();
  await expect(card.getByText("Motif", { exact: true })).toBeVisible();
  await expect(card.getByText("Possible", { exact: true })).toBeVisible();
  await expect(card.getByText("identity")).toBeVisible();
  await expect(card.getByText(/Author-entered · 3 targets/)).toBeVisible();
  await expect(card.getByText("Unreviewed", { exact: true })).toBeVisible();

  const kindFilters = projectDialog.getByRole("group", { name: "Filter meaning records by kind" });
  const statusFilters = projectDialog.getByRole("group", {
    name: "Filter meaning records by review status",
  });
  await expect(kindFilters.getByRole("button", { name: "All kinds · 1" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(kindFilters.getByRole("button", { name: "Motif · 1" })).toBeVisible();
  await expect(statusFilters.getByRole("button", { name: "Unreviewed · 1" })).toBeVisible();
  await kindFilters.getByRole("button", { name: "Theme · 0" }).click();
  await expect(projectDialog.getByText("No meaning records match these filters.")).toBeVisible();
  await projectDialog.getByRole("button", { name: "Reset filters" }).click();
  card = projectDialog.getByRole("listitem", { name: "Meaning record: Homecoming" });
  await expect(card).toBeVisible();

  await card.getByRole("button", { name: "Confirm" }).click();
  await expect(card.getByText("Confirmed", { exact: true })).toBeVisible();

  await card.getByRole("button", { name: "Edit" }).click();
  meaningDialog = page.getByRole("dialog", { name: "Edit meaning record." });
  await expect(meaningDialog.getByLabel("Title")).toBeFocused();
  await meaningDialog.getByLabel("Title").fill("Discarded title");
  await meaningDialog.getByRole("button", { name: "Cancel" }).click();
  await expect(meaningDialog).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Edit" })).toBeFocused();
  await expect(card.getByText("Homecoming")).toBeVisible();

  await card.getByRole("button", { name: "Edit" }).click();
  meaningDialog = page.getByRole("dialog", { name: "Edit meaning record." });
  await expect(meaningDialog.getByLabel("Title")).toBeFocused();
  await meaningDialog.getByLabel("Title").fill("Homecoming revised");
  await meaningDialog.getByRole("button", { name: "Save changes" }).click();
  await expect(meaningDialog).toHaveCount(0);
  card = projectDialog.getByRole("listitem", { name: "Meaning record: Homecoming revised" });
  await expect(card).toBeVisible();
  await expect(card.getByText("Unreviewed", { exact: true })).toBeVisible();
  await expect(card.getByText(/^Scene · /)).toBeVisible();

  await card.getByRole("button", { name: "Attach" }).click();
  meaningDialog = page.getByRole("dialog", { name: "Attach evidence." });
  await meaningDialog.getByRole("button", { name: "Attach evidence" }).click();
  await expect(meaningDialog).toHaveCount(0);
  await expect(card.getByText(/The tide went out at dawn/)).toBeVisible();
  await card.getByRole("button", { name: "Remove evidence from The Salt Road" }).click();
  await expect(card.getByText(/The tide went out at dawn/)).toHaveCount(0);

  await card.getByRole("button", { name: "Supersede" }).click();
  meaningDialog = page.getByRole("dialog", { name: "Supersede this meaning record?" });
  await meaningDialog.getByRole("button", { name: "Supersede" }).click();
  await expect(card.getByText("Superseded", { exact: true })).toBeVisible();
  await expect(card.getByText("Superseded meaning records are read-only.")).toBeVisible();
  await expect(card.getByRole("button", { name: "Edit" })).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Archive" })).toHaveCount(0);

  await projectDialog.getByRole("button", { name: "Add meaning" }).click();
  meaningDialog = page.getByRole("dialog", { name: "Add a meaning record." });
  await meaningDialog.getByLabel("Title").fill("Temporary theme");
  await meaningDialog.getByLabel("Statement").fill("Temporary statement.");
  await expect(meaningDialog.getByRole("button", { name: "Add meaning" })).toBeEnabled();
  await page.keyboard.press("Control+Enter");
  await expect(meaningDialog).toHaveCount(0);
  const tempCard = projectDialog.getByRole("listitem", { name: "Meaning record: Temporary theme" });
  await tempCard.getByRole("button", { name: "Archive" }).click();
  meaningDialog = page.getByRole("dialog", { name: "Archive this meaning record?" });
  await meaningDialog.getByRole("button", { name: "Archive" }).click();
  await expect(projectDialog.getByText("Temporary theme")).toHaveCount(0);
  await expect(projectDialog.getByText("Homecoming revised")).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  );
  expect(overflow).toBe(false);
  expect(await page.locator("[data-sonner-toast]").count()).toBe(0);
  expect(externalRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});
