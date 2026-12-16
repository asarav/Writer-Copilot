import { expect, openProjectDialog, test, type Page } from "./support/fixtures";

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

async function openBoards(page: Page) {
  const projectDialog = await openProjectDialog(page);
  await projectDialog.getByRole("tab", { name: "Visuals" }).click();
  await expect(projectDialog.getByRole("heading", { name: "Visuals" })).toBeVisible();
  await projectDialog.getByRole("button", { name: "Boards" }).click();
  await expect(projectDialog.getByRole("button", { name: "New board" })).toBeVisible();
  return projectDialog;
}

test("curates canon and mood boards with keyboard controls, validation, persistence, and responsive layout", async ({
  page,
}) => {
  const { externalRequests, pageErrors } = monitorErrors(page);
  await page.setViewportSize({ width: 1440, height: 1000 });
  const projectDialog = await openBoards(page);

  const canonButton = projectDialog.getByRole("button", { name: /^Saltmere visual canon/ });
  await canonButton.click();
  await expect(projectDialog.getByRole("heading", { name: "Saltmere visual canon" })).toBeVisible();
  const mara = projectDialog.getByRole("listitem", { name: "Board item: Mara at the tideline" });
  await expect(mara).toBeVisible();
  await expect(mara.getByText("Canon: Approved")).toBeVisible();
  await expect(mara.getByText("Rights: Cleared for publication")).toBeVisible();
  await expect(
    mara.getByRole("button", { name: "Move Mara at the tideline earlier in People" }),
  ).toBeDisabled();

  // Create a board with required validation, then add approved assets and an entity card.
  await projectDialog.getByRole("button", { name: "New board" }).click();
  let dialog = page.getByRole("dialog", { name: "New board" });
  await expect(dialog.getByLabel("Title")).toBeFocused();
  await expect(dialog.getByText("Required")).toBeVisible();
  await dialog.getByRole("button", { name: "Create board" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Enter a board title before saving.");
  await dialog.getByLabel("Title").fill("Harbour faces");
  await dialog.getByLabel("Description (optional)").fill("Chosen references for the harbour cast.");
  await page.keyboard.press("Control+Enter");
  await expect(dialog).toHaveCount(0);
  await expect(projectDialog.getByRole("heading", { name: "Harbour faces" })).toBeVisible();
  await expect(projectDialog.getByText("This board has no items yet.")).toBeVisible();

  await projectDialog.getByRole("button", { name: "Add item" }).click();
  dialog = page.getByRole("dialog", { name: "Add item to board" });
  await expect(dialog.getByLabel("Item type")).toBeVisible();
  await expect(dialog.getByRole("radio", { name: "Select Mara at the tideline" })).toBeEnabled();
  await expect(dialog.getByRole("radio", { name: "Select Chart of the missing road" })).toHaveCount(
    0,
  );
  await expect(dialog.getByRole("button", { name: "Add to board" })).toBeDisabled();
  await dialog.getByRole("radio", { name: "Select Mara at the tideline" }).check();
  await dialog.getByLabel("Size").selectOption("wide");
  await dialog.getByLabel("Group label (optional)").fill("People");
  await dialog.getByLabel("Note (optional)").fill("Defines Mara's silhouette.");
  await page.keyboard.press("Control+Enter");
  await expect(dialog).toHaveCount(0);
  const newMara = projectDialog.getByRole("listitem", { name: "Board item: Mara at the tideline" });
  await expect(newMara).toBeVisible();
  await expect(newMara.getByText("Defines Mara's silhouette.")).toBeVisible();

  await projectDialog.getByRole("button", { name: "Add item" }).click();
  dialog = page.getByRole("dialog", { name: "Add item to board" });
  await dialog.getByLabel("Item type").selectOption("entity");
  await dialog.getByRole("radio", { name: "Select Ivo Marrow" }).check();
  await dialog.getByLabel("Group label (optional)").fill("People");
  await dialog.getByRole("button", { name: "Add to board" }).click();
  await expect(dialog).toHaveCount(0);
  const ivo = projectDialog.getByRole("listitem", { name: "Board item: Ivo Marrow" });
  await ivo.getByRole("button", { name: "Move Ivo Marrow earlier in People" }).click();
  await expect(projectDialog.getByRole("status")).toContainText(
    "Ivo Marrow moved earlier in People.",
  );
  await expect(
    ivo.getByRole("button", { name: "Move Ivo Marrow earlier in People" }),
  ).toBeDisabled();
  await expect(ivo.getByRole("button", { name: "Move Ivo Marrow later in People" })).toBeFocused();

  // Edit item and board.
  await newMara.getByRole("button", { name: "Edit item: Mara at the tideline" }).click();
  dialog = page.getByRole("dialog", { name: "Edit item: Mara at the tideline" });
  await dialog.getByLabel("Size").selectOption("tall");
  await dialog.getByLabel("Note (optional)").fill("Lead portrait for early chapters.");
  await dialog.getByRole("button", { name: "Save item" }).click();
  await expect(dialog).toHaveCount(0);
  const editedMara = projectDialog.getByRole("listitem", {
    name: "Board item: Mara at the tideline",
  });
  await expect(editedMara.getByText("Lead portrait for early chapters.")).toBeVisible();
  await editedMara.getByRole("button", { name: "View asset" }).click();
  const detail = page.getByRole("dialog", { name: "Mara at the tideline" });
  await expect(detail).toBeVisible();
  await detail.getByRole("button", { name: "Close", exact: true }).click();
  await expect(detail).toHaveCount(0);

  // Reload persistence and mood-board exploratory markers.
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  const reloaded = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  if ((await reloaded.count()) === 0) {
    await page.getByRole("button", { name: "Project health and settings" }).click();
  }
  await expect(reloaded).toBeVisible();
  await reloaded.getByRole("tab", { name: "Visuals" }).click();
  await reloaded.getByRole("button", { name: "Boards" }).click();
  await expect(reloaded.getByRole("button", { name: "New board" })).toBeVisible();
  await expect(reloaded.getByRole("heading", { name: "Harbour faces" })).toBeVisible();
  await reloaded.getByRole("button", { name: /^Saltmere mood board/ }).click();
  await expect(reloaded.getByRole("heading", { name: "Saltmere mood board" })).toBeVisible();
  const chart = reloaded.getByRole("listitem", { name: "Board item: Chart of the missing road" });
  await expect(chart.getByText("Exploratory · Not canon approved")).toBeVisible();
  await reloaded.getByRole("button", { name: "Add item" }).click();
  dialog = page.getByRole("dialog", { name: "Add item to board" });
  await expect(dialog.getByText("Exploratory · Not canon approved").first()).toBeVisible();
  await expect(
    dialog.getByRole("radio", { name: "Select Chart of the missing road" }),
  ).toBeDisabled();
  await dialog.getByRole("button", { name: "Cancel" }).click();

  // Delete the authored board with confirmation; source records stay.
  await reloaded.getByRole("button", { name: /^Harbour faces/ }).click();
  await expect(reloaded.getByRole("heading", { name: "Harbour faces" })).toBeVisible();
  await reloaded.getByRole("button", { name: "Edit board" }).click();
  dialog = page.getByRole("dialog", { name: "Edit board" });
  await dialog.getByLabel("Title").fill("Harbour faces revised");
  await dialog.getByRole("button", { name: "Save board" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(reloaded.getByRole("heading", { name: "Harbour faces revised" })).toBeVisible();
  await reloaded.getByRole("button", { name: "Delete board" }).click();
  const confirm = page.getByRole("dialog", { name: "Delete “Harbour faces revised”?" });
  await confirm.getByRole("button", { name: "Delete board" }).click();
  await expect(reloaded.getByRole("heading", { name: "Harbour faces revised" })).toHaveCount(0);
  await expect(reloaded.getByRole("button", { name: /^Harbour faces revised/ })).toHaveCount(0);

  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 1280, height: 800 },
    { width: 760, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await reloaded.getByRole("button", { name: /^Saltmere visual canon/ }).click();
    await expect(reloaded.getByRole("heading", { name: "Saltmere visual canon" })).toBeVisible();
    await expect(
      reloaded.getByRole("listitem", { name: "Board item: Mara at the tideline" }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1),
    ).toBe(false);
    const box = await reloaded.boundingBox();
    if (!box) throw new Error("Project dialog should have a bounding box.");
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
  }

  expect(externalRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});
