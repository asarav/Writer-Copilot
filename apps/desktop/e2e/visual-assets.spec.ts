import {
  createEntity,
  expect,
  openEntities,
  openProjectDialog,
  test,
  type Page,
} from "./support/fixtures";

const STORAGE_KEY = "writer-copilot.mock.v1";

function monitorErrors(page: Page) {
  const externalRequests: string[] = [];
  const pageErrors: string[] = [];
  page.on("request", (request) => {
    const url = request.url();
    if (
      !url.startsWith("http://localhost:1420") &&
      !url.startsWith("data:") &&
      !url.startsWith("blob:")
    ) {
      externalRequests.push(url);
    }
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") pageErrors.push(message.text());
  });
  return { externalRequests, pageErrors };
}

async function openVisualsFromWorkspace(page: Page) {
  const projectDialog = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  if ((await projectDialog.count()) === 0) {
    await page.getByRole("button", { name: "Project health and settings" }).click();
  }
  await expect(projectDialog).toBeVisible();
  await projectDialog.getByRole("tab", { name: "Visuals" }).click();
  await expect(projectDialog.getByRole("heading", { name: "Visuals" })).toBeVisible();
  return projectDialog;
}

async function minimumDialogFontSize(dialog: ReturnType<Page["getByRole"]>) {
  return await dialog.evaluate((node) => {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    let minimum = Number.POSITIVE_INFINITY;
    while (walker.nextNode()) {
      const text = walker.currentNode.textContent?.trim();
      if (!text) continue;
      const element = walker.currentNode.parentElement;
      if (!element) continue;
      const style = getComputedStyle(element);
      if (style.display === "none" || style.visibility === "hidden") continue;
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      const size = Number.parseFloat(style.fontSize);
      if (Number.isFinite(size)) minimum = Math.min(minimum, size);
    }
    return minimum;
  });
}

test("imports, links, reviews, publishes, persists, and filters visual assets", async ({
  page,
}) => {
  const { externalRequests, pageErrors } = monitorErrors(page);
  await page.setViewportSize({ width: 1280, height: 800 });

  const drawer = await openEntities(page);
  await createEntity(page, drawer, "Mara Venn", {
    kind: "character",
    description: "The cartographer's daughter.",
  });
  await drawer.getByRole("button", { name: "Close dialog" }).click();
  await expect(drawer).toHaveCount(0);

  const projectDialog = await openVisualsFromWorkspace(page);
  const chart = projectDialog.getByRole("listitem", {
    name: "Visual asset: Chart of the missing road",
  });
  const mara = projectDialog.getByRole("listitem", { name: "Visual asset: Mara at the tideline" });
  const house = projectDialog.getByRole("listitem", { name: "Visual asset: The house that moved" });
  await expect(chart).toBeVisible();
  await expect(mara).toBeVisible();
  await expect(house).toBeVisible();
  await expect(projectDialog.getByRole("listitem")).toHaveCount(3);

  await expect(chart.getByText("Canon: Reference")).toBeVisible();
  await expect(chart.getByText("Rights: Unreviewed")).toBeVisible();
  await expect(mara.getByText("Canon: Approved")).toBeVisible();
  await expect(mara.getByText("Rights: Cleared for publication")).toBeVisible();
  await expect(house.getByText("Canon: Candidate")).toBeVisible();
  await expect(house.getByText("Rights: Not cleared")).toBeVisible();

  await projectDialog.getByRole("button", { name: "Add visual" }).click();
  let dialog = page.getByRole("dialog", { name: "Add a visual asset." });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Title")).toBeFocused();
  await expect(dialog.getByRole("button", { name: "Add visual" })).toBeDisabled();

  await dialog.getByRole("button", { name: "Use sample image the-house-that-moved.png" }).click();
  await expect(dialog.getByAltText("Selected image preview")).toBeVisible();
  await dialog.getByLabel("Title").fill("Harbour at dusk study");
  await dialog.getByLabel("Type").selectOption("scene");
  await dialog.getByLabel("Alt text").fill("A harbour wall in dusk light with a red horizon.");
  await dialog.getByLabel("Description").fill("Colour and lighting study for the opening scene.");
  const entityGroup = dialog.getByRole("group", { name: "Story entities" });
  await entityGroup.getByRole("button", { name: "Mara Venn" }).click();
  await expect(
    dialog
      .getByRole("list", { name: "Selected linked entities" })
      .getByText("Character · Mara Venn"),
  ).toBeVisible();
  await dialog.getByLabel("Creator").fill("Test Studio");
  await dialog.getByLabel("Source URL").fill("https://studio.example/harbour");
  await dialog.getByLabel("Attribution").fill("Commissioned study");
  await dialog.getByLabel("License").fill("Project license");
  await dialog.getByLabel("Restrictions").fill("No standalone reuse.");
  await expect(dialog.getByRole("button", { name: "Add visual" })).toBeEnabled();
  await page.keyboard.press("Control+Enter");
  await expect(dialog).toHaveCount(0);

  let imported = projectDialog.getByRole("listitem", {
    name: "Visual asset: Harbour at dusk study",
  });
  await expect(imported).toBeVisible();
  await expect(imported.getByText("Scene", { exact: true })).toBeVisible();
  await expect(imported.getByText("Canon: Reference")).toBeVisible();
  await expect(imported.getByText("Rights: Unreviewed")).toBeVisible();
  await expect(imported.getByText("Character · Mara Venn")).toBeVisible();

  await imported.getByRole("button", { name: "View details" }).click();
  dialog = page.getByRole("dialog", { name: "Harbour at dusk study" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Harbour at dusk study" })).toBeFocused();
  await expect(
    dialog.getByAltText("A harbour wall in dusk light with a red horizon."),
  ).toBeVisible();
  await expect(dialog.getByText("Test Studio")).toBeVisible();
  await expect(dialog.getByRole("link", { name: /studio\.example\/harbour/ })).toHaveAttribute(
    "href",
    "https://studio.example/harbour",
  );
  await expect(dialog.getByText("Character · Mara Venn")).toBeVisible();

  await dialog.getByRole("button", { name: "Approve as canon" }).click();
  await expect(dialog.getByText("Canon: Approved").first()).toBeVisible();
  await expect(dialog.getByText("Rights: Unreviewed").first()).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Mark published" })).toBeDisabled();

  await dialog.getByLabel("Publication rights note (optional)").fill("Signed licence on file.");
  await dialog.getByRole("button", { name: "Clear for publication" }).click();
  await expect(dialog.getByText("Rights: Cleared for publication").first()).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Mark published" })).toBeEnabled();
  await dialog.getByRole("button", { name: "Mark published" }).click();
  await expect(dialog.getByText("Canon: Published").first()).toBeVisible();
  await expect(dialog.getByText("Rights: Cleared for publication").first()).toBeVisible();
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(dialog).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  const reloadedDialog = await openVisualsFromWorkspace(page);
  imported = reloadedDialog.getByRole("listitem", { name: "Visual asset: Harbour at dusk study" });
  await expect(imported).toBeVisible();
  await expect(imported.getByText("Canon: Published")).toBeVisible();
  await expect(imported.getByText("Rights: Cleared for publication")).toBeVisible();
  await expect(imported.getByText("Character · Mara Venn")).toBeVisible();

  const typeFilters = reloadedDialog.getByRole("group", {
    name: "Filter visual assets by type",
  });
  const canonFilters = reloadedDialog.getByRole("group", {
    name: "Filter visual assets by canon status",
  });
  await typeFilters.getByRole("button", { name: "Scene · 1" }).click();
  await expect(imported).toBeVisible();
  await expect(reloadedDialog.getByRole("listitem", { name: /^Visual asset:/ })).toHaveCount(1);
  await canonFilters.getByRole("button", { name: "Published · 1" }).click();
  await expect(imported).toBeVisible();
  await typeFilters.getByRole("button", { name: "Map · 1" }).click();
  await expect(reloadedDialog.getByText("No visual assets match these filters.")).toBeVisible();
  await reloadedDialog.getByRole("button", { name: "Reset filters" }).click();
  await expect(reloadedDialog.getByRole("listitem", { name: /^Visual asset:/ })).toHaveCount(4);
  await expect(reloadedDialog.getByText("Showing 4 of 4 visual assets")).toBeVisible();

  expect(
    await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1),
  ).toBe(false);
  expect(await minimumDialogFontSize(reloadedDialog)).toBeGreaterThanOrEqual(10);
  expect(externalRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("edits provenance, keeps nested Escape local, and supersedes into a read-only lock", async ({
  page,
}) => {
  const { externalRequests, pageErrors } = monitorErrors(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openProjectDialog(page);
  const projectDialog = await openVisualsFromWorkspace(page);
  let card = projectDialog.getByRole("listitem", { name: "Visual asset: Mara at the tideline" });
  await expect(card).toBeVisible();
  await expect(card.getByText("Rights: Cleared for publication")).toBeVisible();

  await card.getByRole("button", { name: "Edit" }).click();
  let dialog = page.getByRole("dialog", { name: "Edit visual asset." });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Title")).toBeFocused();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Edit" })).toBeFocused();

  await card.getByRole("button", { name: "Edit" }).click();
  dialog = page.getByRole("dialog", { name: "Edit visual asset." });
  await dialog.getByLabel("License").fill("Extended project license");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(card.getByText("Rights: Unreviewed")).toBeVisible();
  await expect(card.getByText("Canon: Approved")).toBeVisible();
  await expect(card.getByRole("button", { name: "Edit" })).toBeFocused();

  await card.getByRole("button", { name: "View details" }).click();
  const detail = page.getByRole("dialog", { name: "Mara at the tideline" });
  await expect(detail).toBeVisible();
  await expect(detail.getByText("Rights: Unreviewed").first()).toBeVisible();
  await expect(detail.getByText("Canon: Approved").first()).toBeVisible();

  await detail.getByRole("button", { name: "Edit" }).click();
  dialog = page.getByRole("dialog", { name: "Edit visual asset." });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(detail).toBeVisible();

  await detail.getByRole("button", { name: "Supersede visual asset" }).click();
  let confirm = page.getByRole("dialog", { name: "Supersede visual asset?" });
  await expect(confirm).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(confirm).toHaveCount(0);
  await expect(detail).toBeVisible();

  await detail.getByRole("button", { name: "Supersede visual asset" }).click();
  confirm = page.getByRole("dialog", { name: "Supersede visual asset?" });
  await confirm.getByRole("button", { name: "Supersede" }).click();
  await expect(confirm).toHaveCount(0);
  await expect(detail.getByText(/Superseded visual assets are read-only/)).toBeVisible();
  await expect(detail.getByText("Canon: Superseded").first()).toBeVisible();
  await expect(detail.getByRole("button", { name: "Edit" })).toHaveCount(0);
  await expect(detail.getByRole("heading", { name: "Mara at the tideline" })).toBeFocused();
  await detail.getByRole("button", { name: "Close", exact: true }).click();
  await expect(detail).toHaveCount(0);

  card = projectDialog.getByRole("listitem", { name: "Visual asset: Mara at the tideline" });
  await expect(card.getByText("Canon: Superseded")).toBeVisible();
  await expect(card.getByText("Superseded · read-only")).toBeVisible();
  await expect(card.getByRole("button", { name: "Edit" })).toHaveCount(0);
  await expect(card.getByRole("button", { name: "View details" })).toBeVisible();

  expect(externalRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("handles missing image files and stays usable without overflow or clipped controls at 760px", async ({
  page,
}) => {
  const { externalRequests, pageErrors } = monitorErrors(page);
  await page.setViewportSize({ width: 760, height: 900 });
  await openProjectDialog(page);
  let projectDialog = await openVisualsFromWorkspace(page);

  await projectDialog.getByRole("button", { name: "Add visual" }).click();
  let dialog = page.getByRole("dialog", { name: "Add a visual asset." });
  await expect(dialog).toBeVisible();
  await expect(
    dialog
      .getByRole("group", { name: "Story entities" })
      .getByRole("button", { name: "Ivo Marrow" }),
  ).toBeVisible();
  const importBox = await dialog.boundingBox();
  expect(importBox).not.toBeNull();
  expect(importBox!.y + importBox!.height).toBeLessThanOrEqual(900);
  expect(await minimumDialogFontSize(dialog)).toBeGreaterThanOrEqual(10);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);

  await page.evaluate((key) => {
    const raw = window.localStorage.getItem(key);
    if (!raw) throw new Error("Mock state should exist.");
    const state = JSON.parse(raw) as {
      currentId: string;
      projects: Array<{ id: string; visualAssetContents: Record<string, unknown> }>;
    };
    const project = state.projects.find((entry) => entry.id === state.currentId);
    if (!project) throw new Error("Current project should exist.");
    delete project.visualAssetContents["10000000-0000-7000-8000-000000000103"];
    window.localStorage.setItem(key, JSON.stringify(state));
  }, STORAGE_KEY);
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  projectDialog = await openVisualsFromWorkspace(page);

  const missingCard = projectDialog.getByRole("listitem", {
    name: "Visual asset: The house that moved",
  });
  await expect(missingCard).toBeVisible();
  await expect(missingCard.getByText("Image file missing")).toBeVisible();
  await expect(missingCard.getByText("Canon: Candidate")).toBeVisible();
  await expect(missingCard.getByText("Rights: Not cleared")).toBeVisible();

  await missingCard.getByRole("button", { name: "View details" }).click();
  dialog = page.getByRole("dialog", { name: "The house that moved" });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByText("The image file is missing from this project. Metadata is still available."),
  ).toBeVisible();
  await expect(
    dialog.getByRole("img", { name: "Image file missing for The house that moved" }),
  ).toBeVisible();
  await expect(
    dialog.getByText(
      "Dark house silhouetted on a sea hill with two paper-lit windows and a red roof.",
    ),
  ).toBeVisible();
  const detailBox = await dialog.boundingBox();
  expect(detailBox).not.toBeNull();
  expect(detailBox!.x).toBeGreaterThanOrEqual(0);
  expect(detailBox!.x + detailBox!.width).toBeLessThanOrEqual(760);
  expect(detailBox!.y + detailBox!.height).toBeLessThanOrEqual(900);
  expect(await minimumDialogFontSize(dialog)).toBeGreaterThanOrEqual(10);
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(dialog).toHaveCount(0);

  expect(
    await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1),
  ).toBe(false);
  expect(await minimumDialogFontSize(projectDialog)).toBeGreaterThanOrEqual(10);

  const dialogBox = await projectDialog.boundingBox();
  expect(dialogBox).not.toBeNull();
  const actionButtons = await projectDialog.getByRole("listitem").getByRole("button").all();
  for (const button of actionButtons) {
    await button.scrollIntoViewIfNeeded();
    await expect(button).toBeVisible();
    const box = await button.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(dialogBox!.x - 1);
    expect(box!.x + box!.width).toBeLessThanOrEqual(dialogBox!.x + dialogBox!.width + 1);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(900);
  }

  expect(externalRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});
