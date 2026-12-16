import {
  createEntity,
  expect,
  openDemo,
  openEntities,
  test,
  type Locator,
  type Page,
} from "./support/fixtures";

function sectionFor(drawer: Locator, heading: string): Locator {
  const id =
    heading === "Character profile" ? "character-profile-heading" : "character-states-heading";
  return drawer.locator(`section[aria-labelledby="${id}"]`);
}

async function addState(
  page: Page,
  drawer: Locator,
  input: {
    kind: string;
    label: string;
    details?: string;
    event?: string;
    timeline?: string;
    time?: string;
    from?: string;
  },
) {
  await drawer.getByRole("button", { name: "Add state" }).click();
  const dialog = page.getByRole("dialog", { name: "Add a character state." });
  await dialog.getByLabel("Kind").selectOption(input.kind);
  await dialog.getByLabel("Label", { exact: true }).fill(input.label);
  if (input.details) await dialog.getByLabel("Details").fill(input.details);
  if (input.event) await dialog.getByLabel("Linked event").selectOption({ label: input.event });
  if (input.timeline) await dialog.getByLabel("Timeline").selectOption({ label: input.timeline });
  if (input.time) await dialog.getByLabel("Time label").fill(input.time);
  if (input.from) await dialog.getByLabel("Valid from").fill(input.from);
  const submit = dialog.getByRole("button", { name: "Add state" });
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(dialog).toHaveCount(0);
}

test("writes, edits, persists, and archives a character profile with ordered states and evidence", async ({
  page,
}) => {
  await openDemo(page);
  await page.getByRole("button", { name: "Project health and settings" }).click();
  const projectDialog = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await projectDialog.getByRole("tab", { name: "Narrative structure" }).click();
  await projectDialog.getByRole("button", { name: "Frames & timelines" }).click();
  await projectDialog.getByRole("button", { name: "Add story timeline" }).click();
  const timelineDialog = page.getByRole("dialog", { name: "Add a timeline." });
  await timelineDialog.getByLabel("Label").fill("Main line");
  await timelineDialog.getByRole("button", { name: "Add timeline" }).click();
  await expect(projectDialog.getByText("Main line")).toBeVisible();
  await projectDialog.getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("button", { name: "Open story entities" }).click();
  const drawer = page.getByRole("dialog", { name: "Entities" });
  await createEntity(page, drawer, "Mara", { kind: "character" });
  const profile = sectionFor(drawer, "Character profile");

  await expect(profile.getByRole("heading", { name: "Character profile" })).toBeVisible();
  await profile.getByRole("button", { name: "Write profile" }).click();
  const profileDialog = page.getByRole("dialog", { name: "Write a character profile." });
  await profileDialog.getByLabel("Summary").fill("A watchful cartographer.");
  await profileDialog.getByLabel("Temperament").fill("Quiet under pressure.");
  await profileDialog.getByLabel("Behavior patterns").fill("Grows still before a decision.");
  await profileDialog.getByRole("button", { name: "Create profile" }).click();
  await expect(profileDialog).toHaveCount(0);
  await expect(profile.getByText("A watchful cartographer.")).toBeVisible();
  await expect(profile.getByText("Quiet under pressure.")).toBeVisible();

  await profile.getByRole("button", { name: "Edit profile" }).click();
  const editDialog = page.getByRole("dialog", { name: "Edit character profile." });
  await expect(editDialog.getByLabel("Summary")).toHaveValue("A watchful cartographer.");
  await editDialog.getByLabel("Summary").fill("A cartographer who came home.");
  await editDialog.getByRole("button", { name: "Save profile" }).click();
  await expect(editDialog).toHaveCount(0);
  await expect(profile.getByText("A cartographer who came home.")).toBeVisible();

  await addState(page, drawer, {
    kind: "goal",
    label: "Sworn to return",
    details: "She will not leave the harbour until the boat is found.",
    event: "The boat returns",
    timeline: "Main line",
    time: "Night",
    from: "2024-03-01",
  });
  await addState(page, drawer, {
    kind: "emotional",
    label: "Lost at sea",
    from: "2024-01-01",
  });
  const states = sectionFor(drawer, "States over time");
  await expect(states.locator("h4")).toHaveText(["Lost at sea", "Sworn to return"]);
  const swornCard = states.locator("li", {
    has: page.getByRole("heading", { name: "Sworn to return" }),
  });
  await expect(swornCard.getByText("Goal", { exact: true })).toBeVisible();
  await expect(swornCard.getByText("Event · The boat returns")).toBeVisible();
  await expect(swornCard.getByText("Timeline · Main line")).toBeVisible();
  await expect(swornCard.getByText("Time · Night")).toBeVisible();
  await expect(swornCard.getByText("Valid · 2024-03-01")).toBeVisible();

  await swornCard.getByRole("button", { name: "Edit" }).click();
  const editStateDialog = page.getByRole("dialog", { name: "Edit character state." });
  await expect(editStateDialog.getByLabel("Label", { exact: true })).toHaveValue("Sworn to return");
  await editStateDialog
    .getByLabel("Details")
    .fill("She will not leave the harbour until the boat is found and named.");
  await editStateDialog.getByRole("button", { name: "Save state" }).click();
  await expect(editStateDialog).toHaveCount(0);
  await expect(
    swornCard.getByText("She will not leave the harbour until the boat is found and named."),
  ).toBeVisible();

  await profile.getByRole("button", { name: "Attach" }).click();
  let evidenceDialog = page.getByRole("dialog", { name: "Attach evidence." });
  await evidenceDialog.getByRole("button", { name: "Attach evidence" }).click();
  await expect(profile.getByText(/The tide went out at dawn/)).toBeVisible();
  await expect(evidenceDialog).toHaveCount(0);

  await swornCard.getByRole("button", { name: "Attach" }).click();
  evidenceDialog = page.getByRole("dialog", { name: /Attach evidence/i });
  await evidenceDialog.getByRole("button", { name: "Attach evidence" }).click();
  await expect(swornCard.getByText(/revision 1/)).toBeVisible();

  await swornCard.getByRole("button", { name: /Open source for The Salt Road/i }).click();
  await expect(page.getByLabel("Find in manuscript")).toHaveValue(
    "The tide went out at dawn and did not come back.",
  );

  await page.reload();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await page.getByRole("button", { name: "Open story entities" }).click();
  const reloadedDrawer = page.getByRole("dialog", { name: "Entities" });
  await reloadedDrawer.getByRole("button", { name: /Mara/ }).first().click();
  await expect(reloadedDrawer.getByText("A cartographer who came home.")).toBeVisible();
  const reloadedStates = sectionFor(reloadedDrawer, "States over time");
  await expect(reloadedStates.locator("h4")).toHaveText(["Lost at sea", "Sworn to return"]);
  const reloadedSworn = reloadedStates.locator("li", {
    has: page.getByRole("heading", { name: "Sworn to return" }),
  });
  await expect(reloadedSworn.getByText(/revision 1/)).toBeVisible();

  await reloadedSworn.getByRole("button", { name: "Archive" }).click();
  const archiveDialog = page.getByRole("dialog", { name: "Archive this character state?" });
  await archiveDialog.getByRole("button", { name: "Archive state" }).click();
  await expect(archiveDialog).toHaveCount(0);
  await expect(reloadedStates.locator("h4")).toHaveText(["Lost at sea"]);
});

test("supports workspace shortcuts, dialog submit, focus return, and entity list keys", async ({
  page,
}) => {
  await openDemo(page);
  await page.keyboard.press("Control+Shift+F");
  await expect(page.getByRole("dialog", { name: /search the manuscript/i })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: /search the manuscript/i })).toHaveCount(0);

  await page.keyboard.press("Control+Shift+E");
  const drawer = page.getByRole("dialog", { name: "Entities" });
  await expect(drawer).toBeVisible();

  for (const name of ["Mara", "Tomas"]) {
    await drawer.getByRole("button", { name: "New entity" }).click();
    const dialog = page.getByRole("dialog", { name: /Name a new entity/i });
    await dialog.getByLabel("Name").fill(name);
    await dialog.getByLabel("Kind").selectOption("character");
    if (name === "Mara") {
      await page.keyboard.press("Control+Shift+F");
      await expect(page.getByRole("dialog", { name: /search the manuscript/i })).toHaveCount(0);
    }
    await page.keyboard.press("Control+Enter");
    await expect(dialog).toHaveCount(0);
    await expect(drawer.getByRole("heading", { name })).toBeVisible();
  }

  const maraRow = drawer.getByRole("button", { name: /^Mara/ }).first();
  const salmereRow = drawer.getByRole("button", { name: /^Saltmere/ }).first();
  const firstRow = drawer.getByRole("button", { name: /^Ivo Marrow/ }).first();
  const tomasRow = drawer.getByRole("button", { name: /^Tomas/ }).first();
  await maraRow.focus();
  await page.keyboard.press("ArrowDown");
  await expect(salmereRow).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(maraRow).toBeFocused();
  await page.keyboard.press("Home");
  await expect(firstRow).toBeFocused();
  await page.keyboard.press("End");
  await expect(tomasRow).toBeFocused();
  await page.keyboard.press("/");
  await expect(drawer.getByLabel("Filter entities")).toBeFocused();
  await expect(drawer.getByText("Press / to filter", { exact: false })).toBeVisible();

  await maraRow.click();
  await drawer.getByRole("button", { name: "Write profile" }).click();
  const profileDialog = page.getByRole("dialog", { name: "Write a character profile." });
  await profileDialog.getByLabel("Summary").fill("A watchful cartographer.");
  await expect(profileDialog.getByText("Ctrl/Cmd+Enter to save")).toBeVisible();
  await page.keyboard.press("Control+Enter");
  await expect(profileDialog).toHaveCount(0);
  await expect(drawer.getByText("A watchful cartographer.")).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Edit profile" })).toBeFocused();

  await drawer.getByRole("button", { name: "Add state" }).click();
  const stateDialog = page.getByRole("dialog", { name: "Add a character state." });
  await stateDialog.getByLabel("Label", { exact: true }).fill("Grieving");
  await expect(stateDialog.getByText("Ctrl/Cmd+Enter to save")).toBeVisible();
  await page.keyboard.press("Control+Enter");
  await expect(stateDialog).toHaveCount(0);
  const states = sectionFor(drawer, "States over time");
  await expect(states.getByRole("heading", { name: "Grieving" })).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Add state" })).toBeFocused();

  await states.getByRole("button", { name: "Archive" }).click();
  const archiveDialog = page.getByRole("dialog", { name: "Archive this character state?" });
  await archiveDialog.getByRole("button", { name: "Archive state" }).click();
  await expect(archiveDialog).toHaveCount(0);
  await expect(states.getByText(/No temporary states yet/)).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
  await expect(drawer.getByRole("button", { name: "Add state" })).toBeFocused();
});

test("marks character evidence stale after the source revision changes", async ({ page }) => {
  const drawer = await openEntities(page);
  await createEntity(page, drawer, "Mara", { kind: "character" });
  const profile = sectionFor(drawer, "Character profile");
  await profile.getByRole("button", { name: "Write profile" }).click();
  const profileDialog = page.getByRole("dialog", { name: "Write a character profile." });
  await profileDialog.getByLabel("Summary").fill("A watchful cartographer.");
  await profileDialog.getByRole("button", { name: "Create profile" }).click();
  await expect(profile.getByText("A watchful cartographer.")).toBeVisible();
  await profile.getByRole("button", { name: "Attach" }).click();
  let evidenceDialog = page.getByRole("dialog", { name: "Attach evidence." });
  await evidenceDialog.getByRole("button", { name: "Attach evidence" }).click();
  await expect(profile.getByText(/The tide went out at dawn/)).toBeVisible();

  await drawer.getByRole("button", { name: "Add state" }).click();
  const stateDialog = page.getByRole("dialog", { name: "Add a character state." });
  await stateDialog.getByLabel("Label", { exact: true }).fill("Wounded");
  const submit = stateDialog.getByRole("button", { name: "Add state" });
  await expect(submit).toBeEnabled();
  await submit.click();
  const states = sectionFor(drawer, "States over time");
  const card = states.locator("li", { has: page.getByRole("heading", { name: "Wounded" }) });
  await card.getByRole("button", { name: "Attach" }).click();
  evidenceDialog = page.getByRole("dialog", { name: /Attach evidence/i });
  await evidenceDialog.getByRole("button", { name: "Attach evidence" }).click();
  await expect(card.getByText(/revision 1/)).toBeVisible();

  await drawer.getByRole("button", { name: "Close dialog" }).click();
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

  await page.getByRole("button", { name: "Open story entities" }).click();
  const reopened = page.getByRole("dialog", { name: "Entities" });
  await reopened.getByRole("button", { name: /Mara/ }).first().click();
  const staleProfile = sectionFor(reopened, "Character profile");
  const staleStates = sectionFor(reopened, "States over time");
  await expect(staleProfile.getByText(/Stale anchor/)).toBeVisible();
  await expect(staleProfile.getByText(/The quoted passage stays here/)).toBeVisible();
  await expect(staleStates.getByText(/Stale anchor/)).toBeVisible();
  await expect(
    reopened.getByRole("button", { name: /Open source for The Salt Road/i }),
  ).toHaveCount(0);
});

test("fits the character profile and state dialogs at all supported window sizes", async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  const externalRequests: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => consoleErrors.push(error.message));
  page.on("request", (request) => {
    const url = request.url();
    if (!/^https?:/.test(url)) return;
    if (/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/)/.test(url)) return;
    externalRequests.push(url);
  });

  const drawer = await openEntities(page);
  await createEntity(page, drawer, "Mara", { kind: "character" });
  const profile = sectionFor(drawer, "Character profile");
  await profile.getByRole("button", { name: "Write profile" }).click();
  let dialog = page.getByRole("dialog", { name: "Write a character profile." });
  await dialog.getByLabel("Summary").fill("A watchful cartographer.");
  await dialog.getByRole("button", { name: "Create profile" }).click();
  await expect(profile.getByText("A watchful cartographer.")).toBeVisible();
  await drawer.getByRole("button", { name: "Add state" }).click();
  dialog = page.getByRole("dialog", { name: "Add a character state." });
  await dialog.getByLabel("Label", { exact: true }).fill("Grieving");
  await expect(dialog.getByRole("button", { name: "Add state" })).toBeEnabled();
  await dialog.getByRole("button", { name: "Add state" }).click();
  await expect(sectionFor(drawer, "States over time").getByText("Grieving")).toBeVisible();

  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 1280, height: 800 },
    { width: 760, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    const openDrawer = page.getByRole("dialog", { name: "Entities" });
    await expect(openDrawer.getByRole("heading", { name: "Character profile" })).toBeVisible();

    const overflow = await page.evaluate(() => ({
      document: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      body: document.body.scrollWidth > document.body.clientWidth + 1,
    }));
    expect(overflow).toEqual({ document: false, body: false });

    await sectionFor(openDrawer, "Character profile")
      .getByRole("button", { name: "Edit profile" })
      .click();
    const profileDialog = page.getByRole("dialog", { name: "Edit character profile." });
    await expect(profileDialog).toBeVisible();
    let box = await profileDialog.boundingBox();
    if (!box) throw new Error("The profile dialog should have a bounding box.");
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    const saveBox = await profileDialog.getByRole("button", { name: "Save profile" }).boundingBox();
    if (!saveBox) throw new Error("The profile save button should have a bounding box.");
    expect(saveBox.y + saveBox.height).toBeLessThanOrEqual(viewport.height);
    await profileDialog.getByRole("button", { name: "Cancel" }).click();
    await expect(profileDialog).toHaveCount(0);

    await openDrawer.getByRole("button", { name: "Add state" }).click();
    const stateDialog = page.getByRole("dialog", { name: "Add a character state." });
    await expect(stateDialog.getByRole("button", { name: "Add state" })).toBeVisible();
    box = await stateDialog.boundingBox();
    if (!box) throw new Error("The state dialog should have a bounding box.");
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    const stateSaveBox = await stateDialog.getByRole("button", { name: "Add state" }).boundingBox();
    if (!stateSaveBox) throw new Error("The state save button should have a bounding box.");
    expect(stateSaveBox.y + stateSaveBox.height).toBeLessThanOrEqual(viewport.height);
    await stateDialog.getByRole("button", { name: "Cancel" }).click();
    await expect(stateDialog).toHaveCount(0);
  }

  expect(consoleErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
