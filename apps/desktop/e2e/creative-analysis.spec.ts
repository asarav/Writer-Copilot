import { expect, openDemo, test, type Locator, type Page } from "./support/fixtures";

const ENDPOINT = "http://127.0.0.1:11434/v1/chat/completions";
const MODEL = "qwen2.5:7b";

function monitor(page: Page) {
  const external: string[] = [];
  const errors: string[] = [];
  page.on("request", (request) => {
    const url = request.url();
    if (
      !url.startsWith("http://localhost:1420") &&
      !url.startsWith("data:") &&
      !url.startsWith("blob:")
    ) {
      external.push(url);
    }
  });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  return { external, errors };
}

async function openSettingsFromOverview(
  page: Page,
): Promise<{ project: Locator; dialog: Locator }> {
  await openDemo(page);
  await page.getByRole("button", { name: "Project desk" }).click();
  const project = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await expect(project).toBeVisible();
  await project.getByRole("tab", { name: "Overview" }).click();
  await project.getByRole("button", { name: /Local assistant settings/ }).click();
  const dialog = page.getByRole("dialog", { name: "Local assistant" });
  await expect(dialog).toBeVisible();
  return { project, dialog };
}

async function showContextPreview(project: Locator): Promise<void> {
  await project.getByRole("tab", { name: "Review" }).click();
  await project.getByRole("button", { name: "Context preview" }).click();
  await expect(project.getByRole("heading", { name: "Context preview" })).toBeVisible();
  await expect(project.getByRole("heading", { name: "Local draft", exact: true })).toBeVisible();
}

test("runs both creative templates into cited advisory notes with no scores or edits", async ({
  page,
}) => {
  const { external, errors } = monitor(page);
  await page.addInitScript(() => {
    window.localStorage.setItem("writer-copilot.mock-stream-delay-ms", "0");
  });
  const { project, dialog } = await openSettingsFromOverview(page);
  await dialog.getByRole("checkbox", { name: "Turn on the local assistant" }).check();
  await dialog.getByLabel("Local endpoint").fill(ENDPOINT);
  await dialog.getByLabel("Model name").fill(MODEL);
  await dialog.getByRole("checkbox", { name: "Allow in this project" }).check();
  await dialog.getByRole("button", { name: "Save settings" }).click();
  await expect(dialog).toBeHidden();

  await showContextPreview(project);
  const template = project.getByLabel("Draft template");
  await expect(template.locator("option")).toHaveCount(7);
  await expect(
    project.getByText(/Creative templates offer exploratory interpretations, not scores/),
  ).toBeVisible();

  await template.selectOption("explore_creative_angles");
  await expect(project.locator("#local-draft-template-description")).toContainText(
    "Explore creative choices in the selected scope as an interpretation, not a score",
  );
  await project.getByRole("button", { name: "Run local draft" }).click();
  await expect(project.getByRole("region", { name: "Local draft text" })).toContainText(
    "NOTE: Explore creative angles",
  );
  await expect(project.getByRole("region", { name: "Local draft text" })).toContainText(
    "DIMENSION:",
  );

  await template.selectOption("suggest_story_directions");
  await expect(project.locator("#local-draft-template-description")).toContainText(
    "Offer materially different directions",
  );
  await project.getByRole("button", { name: "Run local draft" }).click();
  await expect(project.getByRole("region", { name: "Local draft text" })).toContainText(
    "NOTE: Suggest story directions",
  );
  await expect(project.getByRole("region", { name: "Local draft text" })).toContainText(
    "ALTERNATIVES:",
  );

  await project.getByRole("button", { name: "View advisory notes" }).click();
  await expect(project.getByRole("heading", { name: "Advisory notes", level: 3 })).toBeVisible();
  await expect(project.getByText(/Explore creative angles · template v4/).first()).toBeVisible();
  await expect(project.getByText(/Suggest story directions · template v4/).first()).toBeVisible();
  const notes = project.locator("li[aria-labelledby^='advisory-note-']");
  await expect(notes.first()).toBeVisible();
  expect(await notes.count()).toBeGreaterThanOrEqual(2);
  for (const note of await notes.all()) {
    await expect(note.getByText("Dimension", { exact: true })).toBeVisible();
    await expect(note.getByText("Alternatives", { exact: true })).toBeVisible();
    await expect(note.getByText("Uncertainty", { exact: true })).toBeVisible();
  }
  await expect(project.getByRole("button", { name: /apply|insert/i })).toHaveCount(0);
  await expect(
    project.getByText(/\bCreativity score\b|\bOriginality score\b|\branked\b/i),
  ).toHaveCount(0);

  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(viewport);
    await page.waitForTimeout(150);
    const metrics = await project.evaluate((element) => {
      const panel = element.querySelector(".overflow-y-auto")!;
      const panelRect = panel.getBoundingClientRect();
      const note = element.querySelector("li[aria-labelledby^='advisory-note-']")!;
      const rect = (node: Element) => {
        const box = node.getBoundingClientRect();
        return { top: box.top, bottom: box.bottom };
      };
      const buttons = Array.from(note.querySelectorAll("button")).filter((button) =>
        ["Copy note", "Mark intentional", "Dismiss"].includes(button.textContent?.trim() ?? ""),
      );
      const excerpts = Array.from(note.querySelectorAll("p.max-h-32"));
      return {
        scrollTop: panel.scrollTop,
        panelWidthOverflow: panel.scrollWidth - panel.clientWidth,
        dialogOverflow: element.scrollWidth - element.clientWidth,
        panel: { top: panelRect.top, bottom: panelRect.bottom },
        buttons: buttons.map(rect),
        excerpts: excerpts.map(rect),
      };
    });
    expect(metrics.scrollTop).toBe(0);
    expect(metrics.panelWidthOverflow).toBeLessThanOrEqual(1);
    expect(metrics.dialogOverflow).toBeLessThanOrEqual(1);
    expect(metrics.buttons.length).toBeGreaterThanOrEqual(3);
    for (const button of metrics.buttons) {
      expect(button.top).toBeGreaterThanOrEqual(metrics.panel.top - 1);
      expect(button.bottom).toBeLessThanOrEqual(metrics.panel.bottom + 1);
    }
    expect(metrics.excerpts.length).toBeGreaterThan(0);
    for (const excerpt of metrics.excerpts) {
      expect(excerpt.top).toBeGreaterThanOrEqual(metrics.panel.top - 1);
      expect(excerpt.bottom).toBeLessThanOrEqual(metrics.panel.bottom + 1);
    }
  }

  await page.setViewportSize({ width: 760, height: 900 });
  await page.waitForTimeout(150);
  const narrow = await project.evaluate((element) => {
    const panel = element.querySelector(".overflow-y-auto")!;
    return {
      panelWidthOverflow: panel.scrollWidth - panel.clientWidth,
      dialogOverflow: element.scrollWidth - element.clientWidth,
      pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  expect(narrow.panelWidthOverflow).toBeLessThanOrEqual(1);
  expect(narrow.dialogOverflow).toBeLessThanOrEqual(1);
  expect(narrow.pageOverflow).toBeLessThanOrEqual(1);

  expect(external).toEqual([]);
  expect(errors).toEqual([]);
});
