import {
  createEntity,
  expect,
  openDemo,
  openEntities,
  test,
  type Locator,
  type Page,
} from "./support/fixtures";

const CLAIM = "The harbour gate is watched at night.";

function knowledgeSection(drawer: Locator): Locator {
  return drawer.locator("section[aria-labelledby='character-knowledge-heading']");
}

function knowledgeCard(section: Locator, text: string): Locator {
  return section.locator("ul.mt-4 > li").filter({ hasText: text }).first();
}

function revealCard(dialog: Locator, text: string): Locator {
  return dialog.locator("ul.mt-4 > li").filter({ hasText: text }).first();
}

async function addKnowledge(
  page: Page,
  section: Locator,
  options: {
    claim: string;
    stance?: string;
    accuracy?: string;
    time?: string;
    from?: string;
    keyboard?: boolean;
  },
): Promise<void> {
  await section.getByRole("button", { name: "Add knowledge" }).click();
  const dialog = page.getByRole("dialog", { name: "Add character knowledge." });
  await expect(dialog.getByLabel("Claim")).toBeFocused();
  await expect(dialog.getByText(/(Ctrl|Cmd)\+Enter to save/)).toBeVisible();
  const submit = dialog.getByRole("button", { name: "Add knowledge" });
  await expect(submit).toBeDisabled();
  await dialog.getByLabel("Claim").fill(options.claim);
  if (options.stance) await dialog.getByLabel("Stance").selectOption(options.stance);
  if (options.accuracy) await dialog.getByLabel("Accuracy").selectOption(options.accuracy);
  if (options.time) await dialog.getByLabel("Time label").fill(options.time);
  if (options.from) await dialog.getByLabel("Valid from").fill(options.from);
  await expect(submit).toBeEnabled();
  if (options.keyboard === false) {
    await submit.click();
  } else {
    await page.keyboard.press("Control+Enter");
  }
  await expect(dialog).toHaveCount(0);
}

async function addReveal(page: Page, dialog: Locator, claim: string): Promise<void> {
  await dialog.getByRole("button", { name: "Add reveal" }).click();
  const revealDialog = page.getByRole("dialog", { name: "Add a reader reveal." });
  await expect(revealDialog.getByLabel("Claim")).toBeFocused();
  await expect(revealDialog.getByText(/(Ctrl|Cmd)\+Enter to save/)).toBeVisible();
  await revealDialog.getByLabel("Claim").fill(claim);
  const submit = revealDialog.getByRole("button", { name: "Add reveal" });
  await expect(submit).toBeDisabled();
  const blockSelect = revealDialog.getByLabel("Committed block");
  await expect(blockSelect).toHaveValue("");
  await blockSelect.selectOption({ index: 1 });
  await expect(revealDialog.getByText(/Revision \d+ · block-\d+/)).toBeVisible();
  await expect(submit).toBeEnabled();
  await page.keyboard.press("Control+Enter");
  await expect(revealDialog).toHaveCount(0);
}

async function appendParagraphAndCommit(page: Page, text: string, revision: number) {
  const editor = page.locator(".tiptap");
  await editor.click();
  await editor.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type(text);
  await expect(page.getByRole("status")).toContainText(/Draft saved/, { timeout: 10_000 });
  await page.keyboard.press("Control+s");
  await expect(page.getByRole("status")).toContainText(
    new RegExp(`Revision ${revision} committed`),
    { timeout: 10_000 },
  );
}

test("writes knowledge, shows conflicts, annotates stale evidence, adds a matching reveal, and jumps to sources", async ({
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
  await openDemo(page);
  await page.getByRole("button", { name: "Open Entities" }).click();
  const drawer = page.getByRole("dialog", { name: "Entities" });
  await createEntity(page, drawer, "Mara", { kind: "character" });
  const section = knowledgeSection(drawer);
  await expect(section.getByRole("heading", { name: "Knowledge and beliefs" })).toBeVisible();
  await expect(section.getByText("No knowledge records yet.")).toBeVisible();

  await addKnowledge(page, section, {
    claim: CLAIM,
    stance: "believes",
    accuracy: "inaccurate",
    time: "Before the siege",
    from: "2024-03-01",
  });
  const firstCard = knowledgeCard(section, CLAIM);
  await expect(firstCard).toBeVisible();
  await expect(firstCard.getByText("Believes", { exact: true })).toBeVisible();
  await expect(firstCard.getByText("Inaccurate", { exact: true })).toBeVisible();
  await expect(firstCard.getByText("Unreviewed", { exact: true })).toBeVisible();
  await expect(firstCard.getByText(/^Author-entered claim ·/)).toBeVisible();
  await expect(firstCard.getByText("Frame · Outer frame")).toBeVisible();
  await expect(firstCard.getByText("Time · Before the siege")).toBeVisible();
  await expect(firstCard.getByText("Valid · 2024-03-01")).toBeVisible();
  await expect(firstCard.getByText("No matching reader reveal.")).toBeVisible();
  await expect(firstCard.getByText("No source passage attached.", { exact: false })).toBeVisible();
  await expect(section.getByRole("button", { name: "Add knowledge" })).toBeFocused();

  await addKnowledge(page, section, {
    claim: `  ${CLAIM.toUpperCase()}  `,
    stance: "knows",
    accuracy: "accurate",
    keyboard: false,
  });
  await expect(section.locator("ul.mt-4 > li")).toHaveCount(2);
  await expect(section.getByText("Conflict", { exact: true })).toHaveCount(2);
  await expect(section.getByText(/Both stay visible/).first()).toBeVisible();
  await expect(firstCard.getByText("Knows · Accurate · Unreviewed")).toBeVisible();
  const secondCard = section
    .locator("ul.mt-4 > li")
    .filter({ has: page.getByText("Knows", { exact: true }) })
    .first();
  await firstCard.getByRole("button", { name: /Go to conflicting record/ }).click();
  await expect(secondCard).toBeFocused();

  await firstCard.getByRole("button", { name: "Confirm" }).click();
  await expect(firstCard.getByText("Confirmed", { exact: true })).toBeVisible();
  await expect(firstCard.getByText("Conflict", { exact: true })).toBeVisible();
  await expect(firstCard).toBeFocused();

  await secondCard.getByRole("button", { name: "Reject" }).click();
  await expect(secondCard.getByText("Rejected", { exact: true })).toBeVisible();
  await expect(firstCard.getByText("Conflict", { exact: true })).toHaveCount(0);
  await expect(secondCard).toBeFocused();

  await firstCard.getByRole("button", { name: "Edit" }).click();
  const editKnowledge = page.getByRole("dialog", { name: "Edit knowledge record." });
  await expect(editKnowledge.getByLabel("Claim")).toBeFocused();
  await expect(editKnowledge.getByLabel("Claim")).toHaveValue(CLAIM);
  await editKnowledge.getByRole("button", { name: "Cancel" }).click();
  await expect(editKnowledge).toHaveCount(0);
  await expect(firstCard.getByRole("button", { name: "Edit" })).toBeFocused();

  await firstCard.getByRole("button", { name: "Attach" }).click();
  const evidenceDialog = page.getByRole("dialog", { name: "Attach evidence." });
  await evidenceDialog.getByRole("button", { name: "Attach evidence" }).click();
  await expect(evidenceDialog).toHaveCount(0);
  await expect(
    firstCard.getByText(/The tide went out at dawn and did not come back/),
  ).toBeVisible();

  await drawer.getByRole("button", { name: "Close dialog" }).click();
  await appendParagraphAndCommit(page, "The lighthouse keeper was waiting.", 2);

  await page.getByRole("button", { name: "Open Entities" }).click();
  const reopened = page.getByRole("dialog", { name: "Entities" });
  await reopened.getByRole("button", { name: /^Mara/ }).first().click();
  const reopenedSection = knowledgeSection(reopened);
  const reopenedCard = knowledgeCard(reopenedSection, CLAIM);
  await expect(reopenedCard.getByText(/Stale anchor/)).toBeVisible();
  await expect(
    reopenedCard.getByText(/The tide went out at dawn and did not come back/),
  ).toBeVisible();
  await expect(reopenedCard.getByText("The quoted passage stays here.")).toBeVisible();
  await expect(reopenedCard.getByRole("button", { name: /Open source/ })).toHaveCount(0);

  await reopened.getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("button", { name: "Project desk" }).click();
  let projectDialog = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  const tabs = projectDialog.getByRole("tab");
  await expect(tabs).toHaveCount(11);
  const revealsTab = projectDialog.getByRole("tab", { name: "Reveals" });
  const rulesTab = projectDialog.getByRole("tab", { name: "World rules" });
  const meaningTab = projectDialog.getByRole("tab", { name: "Themes & tone" });
  const narrativeTab = projectDialog.getByRole("tab", { name: "Narrative structure" });
  await narrativeTab.click();
  await expect(narrativeTab).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowRight");
  await expect(rulesTab).toBeFocused();
  await expect(rulesTab).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowRight");
  await expect(meaningTab).toBeFocused();
  await expect(meaningTab).toHaveAttribute("aria-selected", "true");
  const researchTab = projectDialog.getByRole("tab", { name: "Research" });
  await page.keyboard.press("ArrowRight");
  await expect(researchTab).toBeFocused();
  await expect(researchTab).toHaveAttribute("aria-selected", "true");
  const visualsTab = projectDialog.getByRole("tab", { name: "Visuals" });
  await page.keyboard.press("ArrowRight");
  await expect(visualsTab).toBeFocused();
  await expect(visualsTab).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowRight");
  await expect(revealsTab).toBeFocused();
  await expect(revealsTab).toHaveAttribute("aria-selected", "true");
  await expect(projectDialog.getByRole("tabpanel", { name: "Reveals" })).toHaveAttribute(
    "id",
    "project-panel-reveals",
  );
  await expect(
    projectDialog.getByText(/Matching character knowledge uses exact wording/),
  ).toBeVisible();

  await addReveal(page, projectDialog, CLAIM);
  const reveal = revealCard(projectDialog, CLAIM);
  await expect(reveal).toBeVisible();
  await expect(reveal.getByText("Current anchor", { exact: true })).toBeVisible();
  await expect(reveal.getByText(/The tide went out at dawn and did not come back/)).toBeVisible();
  const chips = reveal.getByRole("list", { name: "Matching knowledge" });
  await expect(chips.getByText("Mara").first()).toBeVisible();
  await expect(chips.getByText(/Knows/).first()).toBeVisible();
  await expect(projectDialog.getByRole("button", { name: "Add reveal" })).toBeFocused();

  const statusFilters = projectDialog.getByRole("group", { name: "Filter reveals by status" });
  await expect(statusFilters.getByRole("button", { name: "All · 1" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await statusFilters.getByRole("button", { name: "No match · 0" }).click();
  await expect(projectDialog.getByText("No reveals match this filter.")).toBeVisible();
  await projectDialog.getByRole("button", { name: "Show all statuses" }).click();
  await expect(reveal).toBeVisible();

  await reveal.getByRole("button", { name: /Open source for The Salt Road/i }).click();
  await expect(projectDialog).toHaveCount(0);
  await expect(page.getByLabel("Find in manuscript")).toHaveValue(
    "The tide went out at dawn and did not come back.",
  );

  await page.getByRole("button", { name: "Open Entities" }).click();
  const sourceDrawer = page.getByRole("dialog", { name: "Entities" });
  await sourceDrawer.getByRole("button", { name: /^Mara/ }).first().click();
  const sourceCard = knowledgeCard(knowledgeSection(sourceDrawer), CLAIM);
  await expect(sourceCard.getByText("Matching reader reveals · 1")).toBeVisible();
  await sourceCard.getByRole("button", { name: /Open source for The Salt Road/i }).click();
  await expect(sourceDrawer).toHaveCount(0);
  await expect(page.getByLabel("Find in manuscript")).toHaveValue(
    "The tide went out at dawn and did not come back.",
  );
  await page.getByRole("button", { name: "Back to entities" }).click();
  const returnedDrawer = page.getByRole("dialog", { name: "Entities" });
  await expect(returnedDrawer).toBeVisible();
  await returnedDrawer.getByRole("button", { name: "Close dialog" }).click();
  await expect(returnedDrawer).toHaveCount(0);

  await appendParagraphAndCommit(page, "By morning the gate stood open.", 3);
  await page.getByRole("button", { name: "Project desk" }).click();
  projectDialog = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await expect(projectDialog.getByRole("tab", { name: "Reveals" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  const staleFilters = projectDialog.getByRole("group", { name: "Filter reveals by status" });
  await expect(staleFilters.getByRole("button", { name: "Stale · 1" })).toBeVisible();
  await staleFilters.getByRole("button", { name: "Current · 0" }).click();
  await expect(projectDialog.getByText("No reveals match this filter.")).toBeVisible();
  await projectDialog.getByRole("button", { name: "Show all statuses" }).click();
  const staleReveal = revealCard(projectDialog, CLAIM);
  await expect(staleReveal.getByText("Stale anchor", { exact: true })).toBeVisible();
  await expect(
    staleReveal.getByText(/The tide went out at dawn and did not come back/),
  ).toBeVisible();
  await expect(staleReveal.getByText("Source jump unavailable")).toBeVisible();
  await expect(staleReveal.getByRole("button", { name: /Open source/ })).toHaveCount(0);
  await expect(staleReveal.getByText(/Edit to choose a current committed block/)).toBeVisible();

  await staleReveal.getByRole("button", { name: "Edit" }).click();
  const editReveal = page.getByRole("dialog", { name: "Edit reader reveal." });
  await expect(editReveal.getByLabel("Claim")).toHaveValue(CLAIM);
  const blockSelect = editReveal.getByLabel("Committed block");
  await expect(blockSelect).toHaveValue("");
  await expect(editReveal.getByText(/This reveal is stale/)).toBeVisible();
  await expect(editReveal.getByRole("button", { name: "Save reveal" })).toBeDisabled();
  await blockSelect.selectOption("0");
  await page.keyboard.press("Control+Enter");
  await expect(editReveal).toHaveCount(0);

  const currentReveal = revealCard(projectDialog, CLAIM);
  await expect(currentReveal.getByText("Current anchor", { exact: true })).toBeVisible();
  await expect(currentReveal.getByText(/revision 3/)).toBeVisible();
  await expect(currentReveal.getByRole("button", { name: /Open source/ })).toBeVisible();
  await expect(currentReveal.getByRole("button", { name: "Edit" })).toBeFocused();

  await currentReveal.getByRole("button", { name: "Archive" }).click();
  const archiveDialog = page.getByRole("dialog", { name: "Archive this reader reveal?" });
  await archiveDialog.getByRole("button", { name: "Archive reveal" }).click();
  await expect(archiveDialog).toHaveCount(0);
  await expect(projectDialog.getByText("No reader reveals yet.")).toBeVisible();

  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});

test("lays out knowledge and reveals at three desktop sizes", async ({ page }) => {
  test.setTimeout(90_000);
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
  const drawer = await openEntities(page);
  await createEntity(page, drawer, "Mara", { kind: "character" });
  const section = knowledgeSection(drawer);
  await addKnowledge(page, section, {
    claim: CLAIM,
    stance: "suspects",
    accuracy: "unknown",
    time: "Night",
    from: "2024-01-01",
  });
  await drawer.getByRole("button", { name: "Close dialog" }).click();

  await page.getByRole("button", { name: "Project desk" }).click();
  const seedDialog = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await seedDialog.getByRole("tab", { name: "Reveals" }).click();
  await addReveal(page, seedDialog, CLAIM);
  await seedDialog.getByRole("button", { name: "Close dialog" }).click();
  await expect(seedDialog).toHaveCount(0);

  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 1280, height: 800 },
    { width: 760, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await page.getByRole("button", { name: "Project desk" }).click();
    const dialog = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
    await dialog.getByRole("tab", { name: "Reveals" }).click();

    const revealMetrics = await dialog.evaluate((element) => {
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
    expect(revealMetrics.overflow).toBeLessThanOrEqual(1);
    expect(revealMetrics.box.left).toBeGreaterThanOrEqual(0);
    expect(revealMetrics.box.right).toBeLessThanOrEqual(viewport.width);
    expect(revealMetrics.box.top).toBeGreaterThanOrEqual(0);
    expect(revealMetrics.box.bottom).toBeLessThanOrEqual(viewport.height);
    expect(revealMetrics.minFont).toBeGreaterThanOrEqual(10);

    const tabs = dialog.getByRole("tab");
    await expect(tabs).toHaveCount(11);
    const tabOverflow = await dialog
      .getByRole("tablist", { name: "Project views" })
      .evaluate((node) => node.scrollWidth - node.clientWidth);
    expect(tabOverflow).toBeLessThanOrEqual(1);
    for (const name of [
      "Overview",
      "Narrative structure",
      "World rules",
      "Themes & tone",
      "Research",
      "Visuals",
      "Reveals",
      "Style profile",
      "Mentions",
      "Review",
      "Continuity",
    ]) {
      const tab = dialog.getByRole("tab", { name });
      await expect(tab).toBeVisible();
      const tabBox = await tab.boundingBox();
      expect(tabBox).not.toBeNull();
      expect(tabBox!.x).toBeGreaterThanOrEqual(0);
      expect(tabBox!.x + tabBox!.width).toBeLessThanOrEqual(viewport.width);
    }

    const card = revealCard(dialog, CLAIM);
    await expect(card).toBeVisible();
    await expect(card.getByText("Current anchor")).toBeVisible();
    const editBox = await card.getByRole("button", { name: "Edit" }).boundingBox();
    if (!editBox) throw new Error("The reveal edit button should have a bounding box.");
    expect(editBox.x).toBeGreaterThanOrEqual(0);
    expect(editBox.x + editBox.width).toBeLessThanOrEqual(viewport.width);

    await dialog.getByRole("button", { name: "Add reveal" }).click();
    const revealDialog = page.getByRole("dialog", { name: "Add a reader reveal." });
    await expect(revealDialog).toBeVisible();
    let box = await revealDialog.boundingBox();
    if (!box) throw new Error("The reveal dialog should have a bounding box.");
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    const saveBox = await revealDialog.getByRole("button", { name: "Add reveal" }).boundingBox();
    if (!saveBox) throw new Error("The reveal save button should have a bounding box.");
    expect(saveBox.y + saveBox.height).toBeLessThanOrEqual(viewport.height);
    await revealDialog.getByRole("button", { name: "Cancel" }).click();
    await expect(revealDialog).toHaveCount(0);

    await dialog.getByRole("button", { name: "Close dialog" }).click();
    await expect(dialog).toHaveCount(0);

    await page.getByRole("button", { name: "Open Entities" }).click();
    const openDrawer = page.getByRole("dialog", { name: "Entities" });
    await openDrawer.getByRole("button", { name: /^Mara/ }).first().click();
    const openSection = knowledgeSection(openDrawer);
    await expect(openSection.getByText(CLAIM, { exact: true })).toBeVisible();
    const sectionMetrics = await openSection.evaluate((element) => {
      const overflow = element.scrollWidth - element.clientWidth;
      const fonts = [...element.querySelectorAll("*")]
        .filter((node) => node.childElementCount === 0 && (node.textContent ?? "").trim())
        .map((node) => Number.parseFloat(getComputedStyle(node).fontSize));
      return { overflow, minFont: Math.min(...fonts) };
    });
    expect(sectionMetrics.overflow).toBeLessThanOrEqual(1);
    expect(sectionMetrics.minFont).toBeGreaterThanOrEqual(10);
    const docOverflow = await page.evaluate(() => ({
      document: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      body: document.body.scrollWidth > document.body.clientWidth + 1,
    }));
    expect(docOverflow).toEqual({ document: false, body: false });

    await openSection.getByRole("button", { name: "Add knowledge" }).click();
    const knowledgeDialog = page.getByRole("dialog", { name: "Add character knowledge." });
    await expect(knowledgeDialog).toBeVisible();
    box = await knowledgeDialog.boundingBox();
    if (!box) throw new Error("The knowledge dialog should have a bounding box.");
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    const knowledgeSaveBox = await knowledgeDialog
      .getByRole("button", { name: "Add knowledge" })
      .boundingBox();
    if (!knowledgeSaveBox) throw new Error("The knowledge save button should have a bounding box.");
    expect(knowledgeSaveBox.y + knowledgeSaveBox.height).toBeLessThanOrEqual(viewport.height);
    await knowledgeDialog.getByRole("button", { name: "Cancel" }).click();
    await expect(knowledgeDialog).toHaveCount(0);
    await openDrawer.getByRole("button", { name: "Close dialog" }).click();
    await expect(openDrawer).toHaveCount(0);
  }

  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
