import { createEntity, expect, openDemo, test, type Page } from "./support/fixtures";

const VIEWPORTS = [
  { width: 1440, height: 1000 },
  { width: 1280, height: 800 },
  { width: 760, height: 900 },
];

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
    {
      timeout: 10_000,
    },
  );
}

async function expectNoLayoutIssues(page: Page, surface?: ReturnType<Page["locator"]>) {
  if (surface) {
    const surfaceOverflow = await surface.evaluate(
      (node) => node.scrollWidth > node.clientWidth + 1,
    );
    expect(surfaceOverflow).toBe(false);
  }
  const result = await page.evaluate(() => {
    const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
    const small = Array.from(document.querySelectorAll("body *"))
      .filter((element) => {
        const htmlElement = element as HTMLElement;
        const style = getComputedStyle(htmlElement);
        if (style.display === "none" || style.visibility === "hidden") return false;
        if (htmlElement.getBoundingClientRect().width <= 0) return false;
        if (htmlElement.children.length > 0) return false;
        const text = htmlElement.textContent?.trim() ?? "";
        if (!text) return false;
        return Number.parseFloat(style.fontSize) < 10;
      })
      .map((element) => element.textContent?.trim().slice(0, 40) ?? "");
    return { overflow, small };
  });
  expect(result.overflow).toBe(false);
  expect(result.small).toEqual([]);
}

async function createTransition(
  page: Page,
  section: ReturnType<Page["locator"]>,
  options: {
    eventLabel?: string;
    entityLabel?: string;
    prior: string;
    next: string;
    timing?: "immediate" | "delayed";
    basis?: "explicit" | "deterministic" | "hypothesis";
  },
) {
  await section.getByRole("button", { name: /Record a world change|Add consequence/ }).click();
  const dialog = page.getByRole("dialog", { name: "Record a world change." });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Ctrl/Cmd+Enter to save")).toBeVisible();
  if (options.entityLabel) {
    await dialog.getByLabel("Affected place or organization").selectOption({
      label: options.entityLabel,
    });
  }
  if (options.eventLabel) {
    await dialog.getByLabel("Triggered by event").selectOption({ label: options.eventLabel });
  }
  await dialog.getByLabel("Prior state").fill(options.prior);
  await dialog.getByLabel("New state").fill(options.next);
  if (options.timing) {
    await dialog.getByLabel("Timing").selectOption(options.timing);
  }
  if (options.basis) {
    await dialog.getByLabel("Basis").selectOption(options.basis);
  }
  await page.keyboard.press("Control+Enter");
  await expect(dialog).toHaveCount(0);
}

test("records entity world history with review, stale evidence, source jump, supersede, and archive", async ({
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
  await page.getByRole("button", { name: "Open story entities" }).click();
  const drawer = page.getByRole("dialog", { name: "Entities" });
  await createEntity(page, drawer, "Harbour", { kind: "location" });
  await drawer
    .getByRole("button", { name: /^Harbour/ })
    .first()
    .click();

  const section = drawer.locator("section[aria-labelledby='world-history-heading']");
  await expect(section.getByRole("heading", { name: "World state history" })).toBeVisible();
  await expect(section.getByText("No world state changes recorded yet.")).toBeVisible();

  await createTransition(page, section, {
    eventLabel: "The boat returns",
    prior: "The harbour is open to trade",
    next: "The harbour is closed",
    basis: "hypothesis",
  });
  const card = section.getByRole("listitem", { name: /The harbour is open to trade/ });
  await expect(card).toBeVisible();
  await expect(card.getByText("Hypothesis", { exact: true })).toBeVisible();
  await expect(card.getByText("Prior state → new state", { exact: true })).toBeVisible();
  await expect(card.getByText("Triggered by event · The boat returns")).toBeVisible();
  await expect(section.getByRole("button", { name: "Record a world change" })).toBeFocused();

  await card.getByRole("button", { name: "Confirm" }).click();
  await expect(card.getByText("Confirmed", { exact: true })).toBeVisible();
  await expect(card).toBeFocused();

  await card.getByRole("button", { name: "Edit" }).click();
  let editDialog = page.getByRole("dialog", { name: "Edit world change." });
  await editDialog.getByLabel("New state").fill("The harbour is closed for a week");
  await editDialog.getByRole("button", { name: "Cancel" }).click();
  await expect(editDialog).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Edit" })).toBeFocused();

  await card.getByRole("button", { name: "Edit" }).click();
  editDialog = page.getByRole("dialog", { name: "Edit world change." });
  await editDialog.getByLabel("New state").fill("The harbour is closed for a week");
  await editDialog.getByRole("button", { name: "Save world change" }).click();
  await expect(editDialog).toHaveCount(0);
  await expect(card.getByText("The harbour is closed for a week")).toBeVisible();
  await expect(card.getByText("Unreviewed", { exact: true })).toBeVisible();
  await expect(card.getByRole("button", { name: "Edit" })).toBeFocused();

  await card.getByRole("button", { name: "Attach" }).click();
  const evidenceDialog = page.getByRole("dialog", { name: "Attach evidence." });
  await evidenceDialog.getByRole("button", { name: "Attach evidence" }).click();
  await expect(evidenceDialog).toHaveCount(0);
  await expect(card.getByText(/The tide went out at dawn and did not come back/)).toBeVisible();

  await card.getByRole("button", { name: "Open source for The Salt Road" }).click();
  await expect(drawer).toHaveCount(0);
  await expect(page.getByText("Source opened.")).toBeVisible();
  await page.getByRole("button", { name: "Back to entities" }).click();
  const sourceDrawer = page.getByRole("dialog", { name: "Entities" });
  await expect(sourceDrawer).toBeVisible();
  await sourceDrawer
    .getByRole("button", { name: /^Harbour/ })
    .first()
    .click();
  const sourceCard = sourceDrawer
    .locator("section[aria-labelledby='world-history-heading']")
    .getByRole("listitem", { name: /The harbour is open to trade/ });
  await expect(
    sourceCard.getByRole("button", { name: "Open source for The Salt Road" }),
  ).toBeVisible();

  await sourceDrawer.getByRole("button", { name: "Close dialog" }).click();
  await appendParagraphAndCommit(page, "The lighthouse keeper was waiting.", 2);
  await page.getByRole("button", { name: "Open story entities" }).click();
  const staleDrawer = page.getByRole("dialog", { name: "Entities" });
  await staleDrawer
    .getByRole("button", { name: /^Harbour/ })
    .first()
    .click();
  const staleSection = staleDrawer.locator("section[aria-labelledby='world-history-heading']");
  const staleCard = staleSection.getByRole("listitem", { name: /The harbour is open to trade/ });
  await expect(staleCard.getByText(/Stale anchor/)).toBeVisible();
  await expect(staleCard.getByText("The quoted passage stays here.")).toBeVisible();
  await expect(staleCard.getByRole("button", { name: /Open source/ })).toHaveCount(0);

  await staleCard.getByRole("button", { name: "Supersede" }).click();
  let supersedeDialog = page.getByRole("dialog", { name: "Supersede this world change?" });
  await supersedeDialog.getByRole("button", { name: "Cancel" }).click();
  await expect(staleCard.getByRole("button", { name: "Edit" })).toBeFocused();
  await staleCard.getByRole("button", { name: "Supersede" }).click();
  supersedeDialog = page.getByRole("dialog", { name: "Supersede this world change?" });
  await supersedeDialog.getByRole("button", { name: "Supersede change" }).click();
  await expect(staleCard.getByText("Superseded", { exact: true })).toBeVisible();
  await expect(staleCard).toBeFocused();
  await expect(staleCard.getByRole("button", { name: "Edit" })).toBeDisabled();

  await createTransition(page, staleSection, {
    eventLabel: "The boat returns",
    prior: "The guild meets in the open",
    next: "The guild suspends meetings",
  });
  const secondCard = staleSection.getByRole("listitem", { name: /The guild meets in the open/ });
  await expect(secondCard).toBeVisible();
  await secondCard.getByRole("button", { name: "Archive" }).click();
  let archiveDialog = page.getByRole("dialog", { name: "Archive this world change?" });
  await archiveDialog.getByRole("button", { name: "Cancel" }).click();
  await expect(secondCard.getByRole("button", { name: "Edit" })).toBeFocused();
  await secondCard.getByRole("button", { name: "Archive" }).click();
  archiveDialog = page.getByRole("dialog", { name: "Archive this world change?" });
  await archiveDialog.getByRole("button", { name: "Archive change" }).click();
  await expect(secondCard).toHaveCount(0);
  await expect(staleSection.getByRole("button", { name: "Record a world change" })).toBeFocused();

  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});

test("adds multiple immediate and delayed event consequences from the event record", async ({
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
  await page.getByRole("button", { name: "Open story entities" }).click();
  const entities = page.getByRole("dialog", { name: "Entities" });
  await createEntity(page, entities, "Quay", { kind: "location" });
  await entities.getByRole("button", { name: "Close dialog" }).click();

  await page.getByRole("button", { name: "Open scenes and events" }).click();
  const drawer = page.getByRole("dialog", { name: /Scenes & events/i });
  await drawer.getByRole("tab", { name: "Events" }).click();
  await expect(drawer.getByRole("heading", { name: "World consequences" })).toBeVisible();
  const section = drawer.locator("section[aria-labelledby='world-consequences-heading']");
  await expect(
    section.getByText(/No world consequences recorded for this event yet/),
  ).toBeVisible();

  await section.getByRole("button", { name: "Add consequence" }).click();
  let dialog = page.getByRole("dialog", { name: "Record a world change." });
  await expect(dialog.getByLabel("Affected place or organization")).toBeFocused();
  await expect(dialog.getByLabel("Triggered by event")).not.toHaveValue("");
  await dialog.getByLabel("Affected place or organization").selectOption({ label: "Quay" });
  await dialog.getByLabel("Prior state").fill("The quay is open");
  await dialog.getByLabel("New state").fill("The quay is closed");
  await dialog.getByRole("button", { name: "Record world change" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(section.getByRole("heading", { name: "Immediate · 1" })).toBeVisible();
  await expect(
    section.getByRole("list", { name: "Immediate consequences" }).getByText("The quay is closed"),
  ).toBeVisible();

  await section.getByRole("button", { name: "Add consequence" }).click();
  dialog = page.getByRole("dialog", { name: "Record a world change." });
  await expect(dialog.getByLabel("Triggered by event")).not.toHaveValue("");
  await dialog.getByLabel("Affected place or organization").selectOption({ label: "Quay" });
  await dialog.getByLabel("Prior state").fill("The quay is closed");
  await dialog.getByLabel("New state").fill("Trade resumes after a week");
  await dialog.getByLabel("Timing").selectOption("delayed");
  await dialog.getByLabel("Basis").selectOption("hypothesis");
  await dialog.getByRole("button", { name: "Record world change" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(section.getByRole("heading", { name: "Immediate · 1" })).toBeVisible();
  await expect(section.getByRole("heading", { name: "Delayed · 1" })).toBeVisible();
  await expect(
    section
      .getByRole("list", { name: "Delayed consequences" })
      .getByText("Trade resumes after a week"),
  ).toBeVisible();
  await expect(
    section
      .getByRole("list", { name: "Delayed consequences" })
      .getByText("Hypothesis", { exact: true }),
  ).toBeVisible();

  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});

test("world transition sections and dialogs fit at three desktop sizes", async ({ page }) => {
  await openDemo(page);
  await page.getByRole("button", { name: "Open story entities" }).click();
  const drawer = page.getByRole("dialog", { name: "Entities" });
  await createEntity(page, drawer, "Harbour", { kind: "location" });
  await drawer
    .getByRole("button", { name: /^Harbour/ })
    .first()
    .click();
  const section = drawer.locator("section[aria-labelledby='world-history-heading']");
  await createTransition(page, section, {
    eventLabel: "The boat returns",
    prior: "The harbour is open to trade",
    next: "The harbour is closed",
  });

  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport);
    if ((await page.getByRole("dialog", { name: "Entities" }).count()) === 0) {
      await page.getByRole("button", { name: "Open story entities" }).click();
    }
    const openDrawer = page.getByRole("dialog", { name: "Entities" });
    await openDrawer
      .getByRole("button", { name: /^Harbour/ })
      .first()
      .click();
    const openSection = openDrawer.locator("section[aria-labelledby='world-history-heading']");
    await expect(openSection.getByText("The harbour is closed")).toBeVisible();
    await expectNoLayoutIssues(page, openSection);

    await openSection.getByRole("button", { name: "Record a world change" }).click();
    const dialog = page.getByRole("dialog", { name: "Record a world change." });
    await expect(dialog).toBeVisible();
    await expectNoLayoutIssues(page, dialog);
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toHaveCount(0);
    await openDrawer.getByRole("button", { name: "Close dialog" }).click();
    await expect(openDrawer).toHaveCount(0);

    await page.getByRole("button", { name: "Open scenes and events" }).click();
    const eventDrawer = page.getByRole("dialog", { name: /Scenes & events/i });
    await eventDrawer.getByRole("tab", { name: "Events" }).click();
    const eventSection = eventDrawer.locator(
      "section[aria-labelledby='world-consequences-heading']",
    );
    await expect(eventSection).toBeVisible();
    await expectNoLayoutIssues(page, eventSection);
    await eventSection.getByRole("button", { name: "Add consequence" }).click();
    const consequenceDialog = page.getByRole("dialog", { name: "Record a world change." });
    await expect(consequenceDialog).toBeVisible();
    await expectNoLayoutIssues(page, consequenceDialog);
    await consequenceDialog.getByRole("button", { name: "Cancel" }).click();
    await expect(consequenceDialog).toHaveCount(0);
    await eventDrawer.getByRole("button", { name: "Close dialog" }).click();
    await expect(eventDrawer).toHaveCount(0);
  }
});
