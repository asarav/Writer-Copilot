import { expect, openProjectDialog, test } from "./support/fixtures";

test("keeps offline research notes and sources with provenance, links, filters, copy, and archive", async ({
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
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 1440, height: 1000 });
  let projectDialog = await openProjectDialog(page);
  await projectDialog.getByRole("tab", { name: "Research" }).click();
  await expect(projectDialog.getByRole("heading", { name: "Research" })).toBeVisible();
  await expect(projectDialog.getByText(/never fetched or opened/)).toBeVisible();

  const seededNote = projectDialog.getByRole("listitem", {
    name: "Research note: Harbour light and the inland road",
  });
  await expect(seededNote).toBeVisible();
  await expect(seededNote.getByText(/Certainty: Possible/)).toBeVisible();
  await expect(seededNote.getByText(/1 source/)).toBeVisible();
  await expect(
    seededNote.getByRole("button", { name: /Open chapter: The Salt Road/ }),
  ).toBeVisible();
  await seededNote.getByRole("button", { name: "Copy note" }).click();
  await expect(projectDialog.getByText("Research note copied.")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    "Harbour light and the inland road",
  );

  await seededNote
    .getByRole("button", { name: "Show source: Saltmere harbour survey notes" })
    .click();
  await expect(projectDialog.getByRole("button", { name: "Sources", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const seededSource = projectDialog.getByRole("listitem", {
    name: "Research source: Saltmere harbour survey notes",
  });
  await expect(seededSource).toBeVisible();
  await expect(seededSource).toBeFocused();
  await expect(seededSource).toBeInViewport();
  await projectDialog.getByRole("button", { name: "Notes", exact: true }).click();
  await expect(seededNote).toBeVisible();

  await projectDialog.getByLabel("Search research notes").fill("no-such-research-zzz");
  await expect(projectDialog.getByText("No research notes match these filters.")).toBeVisible();
  await projectDialog.getByRole("button", { name: "Clear filters" }).click();

  await projectDialog.getByRole("button", { name: "Add research note" }).click();
  let dialog = page.getByRole("dialog", { name: "Add research note" });
  await expect(dialog.getByLabel("Title")).toBeFocused();
  await dialog.getByRole("button", { name: "Save note" }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "Enter a research note title before saving.",
  );
  await dialog.getByLabel("Title").fill("Quay light");
  await dialog.getByLabel("Research question").fill("How old is the quay light?");
  await dialog.getByLabel("Finding").fill("The quay light predates the current chart.");
  await dialog.getByLabel("Certainty", { exact: true }).selectOption("likely");
  await dialog.getByRole("checkbox", { name: "Saltmere harbour survey notes" }).check();
  await dialog.getByLabel("Link locator").fill("p. 14");
  await dialog.getByLabel("Excerpt").fill("The quay light burned through the fog.");
  await dialog.getByRole("checkbox", { name: /Chapter The Salt Road/ }).check();
  await dialog.getByRole("checkbox", { name: /Entity Saltmere/ }).check();
  await page.keyboard.press("Control+Enter");
  await expect(dialog).toHaveCount(0);
  const added = projectDialog.getByRole("listitem", { name: "Research note: Quay light" });
  await expect(added).toBeVisible();
  await expect(added).toContainText("p. 14");
  await expect(added.getByRole("button", { name: /Open chapter: The Salt Road/ })).toBeVisible();

  await added.getByRole("button", { name: "Edit" }).click();
  dialog = page.getByRole("dialog", { name: "Edit research note" });
  await expect(dialog.getByLabel("Title")).toBeFocused();
  await dialog.getByLabel("Title").fill("Quay light revised");
  await dialog.getByRole("button", { name: "Save note" }).click();
  await expect(dialog).toHaveCount(0);
  const revised = projectDialog.getByRole("listitem", {
    name: "Research note: Quay light revised",
  });
  await expect(revised).toBeVisible();
  await revised.getByRole("button", { name: "Archive" }).click();
  const confirmNote = page.getByRole("dialog", { name: "Archive this note?" });
  await confirmNote.getByRole("button", { name: "Archive" }).click();
  await expect(revised).toHaveCount(0);

  await projectDialog.getByRole("button", { name: "Sources", exact: true }).click();
  const sourceCard = projectDialog.getByRole("listitem", {
    name: "Research source: Saltmere harbour survey notes",
  });
  await expect(sourceCard).toBeVisible();
  await expect(sourceCard.getByText("Archive", { exact: true }).first()).toBeVisible();
  await expect(sourceCard.locator("a")).toHaveCount(0);
  await expect(sourceCard.getByText(/https:\/\/example\.invalid/)).toBeVisible();
  await sourceCard.getByRole("button", { name: "Copy citation" }).click();
  await expect(projectDialog.getByText("Source citation copied.")).toBeVisible();

  await projectDialog.getByRole("button", { name: "Add source" }).click();
  dialog = page.getByRole("dialog", { name: "Add source" });
  await expect(dialog.getByLabel("Title")).toBeFocused();
  await dialog.getByLabel("Title").fill("Survey field notebook");
  await dialog.getByLabel("Source type").selectOption("interview");
  await dialog.getByLabel("Author").fill("Mara");
  await dialog.getByLabel("URL (citation text only)").fill("https://example.invalid/notebook");
  await page.keyboard.press("Control+Enter");
  await expect(dialog).toHaveCount(0);
  const addedSource = projectDialog.getByRole("listitem", {
    name: "Research source: Survey field notebook",
  });
  await expect(addedSource).toBeVisible();
  await projectDialog.getByLabel("Filter by source type").selectOption("interview");
  await expect(addedSource).toBeVisible();
  await expect(sourceCard).toHaveCount(0);
  await projectDialog.getByLabel("Filter by source type").selectOption("all");
  await addedSource.getByRole("button", { name: "Edit" }).click();
  dialog = page.getByRole("dialog", { name: "Edit source" });
  await dialog.getByLabel("Title").fill("Survey field notebook revised");
  await dialog.getByRole("button", { name: "Save source" }).click();
  await expect(dialog).toHaveCount(0);
  await projectDialog
    .getByRole("listitem", { name: "Research source: Survey field notebook revised" })
    .getByRole("button", { name: "Archive" })
    .click();
  const confirmSource = page.getByRole("dialog", { name: "Archive this source?" });
  await confirmSource.getByRole("button", { name: "Archive" }).click();
  await expect(
    projectDialog.getByRole("listitem", { name: "Research source: Survey field notebook revised" }),
  ).toHaveCount(0);

  await projectDialog.getByRole("button", { name: "Close dialog" }).click();
  await expect(projectDialog).toHaveCount(0);
  await page.keyboard.press("Control+k");
  const palette = page.getByRole("dialog", { name: "Go to" });
  await palette.getByRole("combobox", { name: "Find a destination" }).fill("Research");
  await expect(palette.getByRole("option", { name: /Research/i }).first()).toBeVisible();
  await page.keyboard.press("Escape");

  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 1280, height: 800 },
    { width: 760, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await page.getByRole("button", { name: "Project desk" }).click();
    projectDialog = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
    await projectDialog.getByRole("tab", { name: "Research" }).click();
    await expect(projectDialog.getByRole("heading", { name: "Research" })).toBeVisible();
    await projectDialog.getByRole("button", { name: "Notes", exact: true }).click();
    const metrics = await projectDialog.evaluate((node) => {
      const bounds = node.getBoundingClientRect();
      return {
        overflow: node.scrollWidth - node.clientWidth,
        left: bounds.left,
        right: bounds.right,
      };
    });
    expect(metrics.overflow).toBeLessThanOrEqual(1);
    expect(metrics.left).toBeGreaterThanOrEqual(0);
    expect(metrics.right).toBeLessThanOrEqual(viewport.width);
    const tabOverflow = await projectDialog
      .getByRole("tablist", { name: "Project views" })
      .evaluate((node) => node.scrollWidth - node.clientWidth);
    expect(tabOverflow).toBeLessThanOrEqual(1);
    await expect(projectDialog.getByRole("button", { name: "Add research note" })).toBeVisible();
    await projectDialog.getByRole("button", { name: "Sources", exact: true }).click();
    await expect(
      projectDialog.getByRole("listitem", {
        name: "Research source: Saltmere harbour survey notes",
      }),
    ).toBeVisible();
    await projectDialog.getByRole("button", { name: "Close dialog" }).click();
  }

  expect(externalRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});
