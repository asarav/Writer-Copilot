import { expect, openDemo, test, type Locator, type Page } from "./support/fixtures";

const STORAGE_KEY = "writer-copilot.mock.v1";
const ENDPOINT = "http://127.0.0.1:11434/v1/chat/completions";
const MODEL = "qwen2.5:7b";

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
    if (message.type() === "error") {
      const location = message.location();
      pageErrors.push(`${message.text()} @ ${location.url}:${location.lineNumber}`);
    }
  });
  return { externalRequests, pageErrors };
}

async function openProject(page: Page): Promise<Locator> {
  await openDemo(page);
  await page.getByRole("button", { name: "Project desk" }).click();
  const project = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await expect(project).toBeVisible();
  return project;
}

async function openSettingsFromOverview(page: Page): Promise<{
  project: Locator;
  dialog: Locator;
}> {
  const project = await openProject(page);
  await project.getByRole("tab", { name: "Overview" }).click();
  await project.getByRole("button", { name: /Local assistant settings/ }).click();
  const dialog = page.getByRole("dialog", { name: "Local assistant" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Local endpoint")).toBeVisible();
  return { project, dialog };
}

async function showContextPreview(project: Locator): Promise<Locator> {
  await project.getByRole("tab", { name: "Review" }).click();
  await project.getByRole("button", { name: "Context preview" }).click();
  await expect(project.getByRole("heading", { name: "Context preview" })).toBeVisible();
  await expect(project.getByRole("heading", { name: "Local draft", exact: true })).toBeVisible();
  return project;
}

async function openContextPreview(page: Page) {
  const project = await openProject(page);
  return showContextPreview(project);
}

async function fillAssistantSettings(dialog: Locator, options: { allow: boolean }): Promise<void> {
  await dialog.getByRole("checkbox", { name: "Turn on the local assistant" }).check();
  await dialog.getByLabel("Local endpoint").fill(ENDPOINT);
  await dialog.getByLabel("Model name").fill(MODEL);
  const allow = dialog.getByRole("checkbox", { name: "Allow in this project" });
  if (options.allow) await allow.check();
  else await allow.uncheck();
}

test("opts in from Project desk settings with inline validation and keyboard save", async ({
  page,
}) => {
  const { externalRequests, pageErrors } = monitorErrors(page);
  const { project, dialog } = await openSettingsFromOverview(page);
  await expect(dialog.getByText("Local assistant is off.")).toBeVisible();
  await expect(dialog.getByLabel("Context limit (tokens)")).toHaveValue("8000");

  await dialog.getByRole("checkbox", { name: "Turn on the local assistant" }).check();
  await dialog.getByLabel("Local endpoint").fill("https://example.com/v1/chat/completions");
  await dialog.getByLabel("Model name").fill(MODEL);
  await dialog.getByRole("button", { name: "Save settings" }).click();
  const alert = dialog.getByRole("alert");
  await expect(alert).toContainText("plain http://");
  await expect(dialog.getByLabel("Local endpoint")).toHaveAttribute("aria-invalid", "true");
  await expect(dialog).toBeVisible();

  await dialog.getByLabel("Local endpoint").fill(ENDPOINT);
  await dialog.getByLabel("Context limit (tokens)").fill("250");
  await dialog.getByRole("button", { name: "Save settings" }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "Context limit must be between 1000 and 32000 tokens.",
  );

  await dialog.getByLabel("Context limit (tokens)").fill("8000");
  await dialog.getByRole("checkbox", { name: "Allow in this project" }).check();
  await dialog.getByLabel("Model name").click();
  await page.keyboard.press("Control+Enter");
  await expect(dialog).toBeHidden();

  const stored = await page.evaluate((key) => {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  }, STORAGE_KEY);
  expect(stored.localAssistantSettings.enabled).toBe(true);
  expect(stored.localAssistantSettings.endpoint).toBe(ENDPOINT);
  expect(stored.localAssistantSettings.model).toBe(MODEL);
  const storedProject = stored.projects.find(
    (entry: { name: string }) => entry.name === "The Cartographer's Daughter",
  );
  expect(storedProject.localAssistantPermission.allowed).toBe(true);

  await showContextPreview(project);
  await expect(project.getByRole("button", { name: "Run local draft" })).toBeVisible();
  await expect(project.getByText(MODEL, { exact: false })).toBeVisible();

  expect(externalRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("explains denied projects and opens settings from Context preview", async ({ page }) => {
  const { externalRequests, pageErrors } = monitorErrors(page);
  const project = await openContextPreview(page);
  await expect(project.getByText("Local assistant is off.")).toBeVisible();
  await expect(project.getByRole("button", { name: "Run local draft" })).toHaveCount(0);

  await project.getByRole("button", { name: "Open local assistant settings" }).click();
  const dialog = page.getByRole("dialog", { name: "Local assistant" });
  await expect(dialog).toBeVisible();
  await fillAssistantSettings(dialog, { allow: false });
  await dialog.getByRole("button", { name: "Save settings" }).click();
  await expect(dialog).toBeHidden();

  await expect(project.getByText("Local assistant is not allowed in this project.")).toBeVisible();
  await expect(project.getByRole("button", { name: "Run local draft" })).toHaveCount(0);

  await project.getByRole("button", { name: "Open local assistant settings" }).click();
  await expect(dialog.getByLabel("Local endpoint")).toHaveValue(ENDPOINT);
  await dialog.getByRole("checkbox", { name: "Allow in this project" }).check();
  await dialog.getByRole("button", { name: "Save settings" }).click();
  await expect(dialog).toBeHidden();
  await expect(project.getByRole("button", { name: "Run local draft" })).toBeVisible();

  expect(externalRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("runs a streamed local draft, copies and dismisses it, and never inserts it", async ({
  page,
  context,
}) => {
  const { externalRequests, pageErrors } = monitorErrors(page);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript(() => {
    window.localStorage.setItem("writer-copilot.mock-stream-delay-ms", "0");
  });
  const { project, dialog } = await openSettingsFromOverview(page);
  await fillAssistantSettings(dialog, { allow: true });
  await dialog.getByRole("button", { name: "Save settings" }).click();
  await expect(dialog).toBeHidden();

  await showContextPreview(project);
  await project.getByRole("button", { name: "Run local draft" }).click();
  await expect(project.getByRole("heading", { name: "Untrusted draft" })).toBeVisible();
  await expect(project.getByRole("region", { name: "Local draft text" })).toContainText(
    "NOTE: Summarize scope",
  );
  await expect(project.getByRole("region", { name: "Local draft text" })).toBeInViewport();
  await expect(project.getByRole("button", { name: "Dismiss" })).toBeVisible();
  await expect(project.getByRole("button", { name: /apply|insert/i })).toHaveCount(0);

  await project.getByRole("button", { name: "Copy" }).click();
  await expect(project.getByText(/Draft copied to the clipboard/)).toBeVisible();

  await project.getByRole("button", { name: "Dismiss" }).click();
  await expect(project.getByRole("heading", { name: "Untrusted draft" })).toHaveCount(0);
  await expect(
    project.getByRole("region", { name: "Recent local drafts" }).getByText("Dismissed"),
  ).toBeVisible();

  expect(externalRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("turns a cited local draft into an advisory note and opens its source passage", async ({
  page,
  context,
}) => {
  const { externalRequests, pageErrors } = monitorErrors(page);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript(() => {
    window.localStorage.setItem("writer-copilot.mock-stream-delay-ms", "0");
  });
  const { project, dialog } = await openSettingsFromOverview(page);
  await fillAssistantSettings(dialog, { allow: true });
  await dialog.getByRole("button", { name: "Save settings" }).click();
  await expect(dialog).toBeHidden();

  await showContextPreview(project);
  await project.getByRole("button", { name: "Run local draft" }).click();
  await expect(project.getByRole("region", { name: "Local draft text" })).toContainText(
    "NOTE: Summarize scope",
  );
  await project.getByRole("button", { name: "View advisory notes" }).click();
  await expect(project.getByRole("heading", { name: "Advisory notes", level: 3 })).toBeVisible();
  await expect(project.getByText("Observation").first()).toBeVisible();
  await expect(project.getByText("Suggestion").first()).toBeVisible();
  await expect(project.getByRole("button", { name: /apply|insert/i })).toHaveCount(0);

  const openPassage = project.getByRole("button", { name: "Open passage" }).first();
  await expect(openPassage).toBeVisible();
  await openPassage.click();
  await expect(project).toBeHidden();
  await expect(page.getByRole("button", { name: "Back to review" })).toBeVisible();
  await page.getByRole("button", { name: "Back to review" }).click();
  await expect(project).toBeVisible();
  await project.getByRole("button", { name: "Advisory notes" }).click();

  const firstNote = project.locator("li[aria-labelledby^='advisory-note-']").first();
  await firstNote.getByRole("button", { name: "Mark intentional" }).click();
  await expect(project.getByRole("button", { name: /Intentional \(1\)/ })).toBeVisible();
  await project.getByRole("button", { name: /Intentional \(1\)/ }).click();
  const decided = project.locator("li[aria-labelledby^='advisory-note-']").first();
  await expect(decided.getByText("Intentional")).toBeVisible();
  await decided.getByRole("button", { name: "Reopen" }).click();
  await expect(project.getByRole("button", { name: /Open \([1-9]/ })).toBeVisible();

  expect(externalRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("keeps advisory note decisions and cited excerpts visible without scrolling", async ({
  page,
}) => {
  const { externalRequests, pageErrors } = monitorErrors(page);
  await page.addInitScript(() => {
    window.localStorage.setItem("writer-copilot.mock-stream-delay-ms", "0");
  });
  const { project, dialog } = await openSettingsFromOverview(page);
  await fillAssistantSettings(dialog, { allow: true });
  await dialog.getByRole("button", { name: "Save settings" }).click();
  await expect(dialog).toBeHidden();

  await showContextPreview(project);
  await project.getByRole("button", { name: "Run local draft" }).click();
  await expect(project.getByRole("region", { name: "Local draft text" })).toContainText(
    "NOTE: Summarize scope",
  );
  await project.getByRole("button", { name: "View advisory notes" }).click();
  await expect(project.getByRole("heading", { name: "Advisory notes", level: 3 })).toBeVisible();
  const firstNote = project.locator("li[aria-labelledby^='advisory-note-']").first();
  await expect(firstNote).toBeVisible();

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
        panel: { top: panelRect.top, bottom: panelRect.bottom },
        buttons: buttons.map(rect),
        excerpts: excerpts.map(rect),
      };
    });
    expect(metrics.scrollTop).toBe(0);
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

  expect(externalRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("cancels a running local draft and records cancelled provenance", async ({ page }) => {
  const { externalRequests, pageErrors } = monitorErrors(page);
  const { project, dialog } = await openSettingsFromOverview(page);
  await fillAssistantSettings(dialog, { allow: true });
  await dialog.getByRole("button", { name: "Save settings" }).click();
  await expect(dialog).toBeHidden();
  await showContextPreview(project);

  await page.evaluate(() => {
    window.localStorage.setItem("writer-copilot.mock-stream-delay-ms", "3000");
  });
  await project.getByRole("button", { name: "Run local draft" }).click();
  await project.getByRole("button", { name: "Cancel" }).click();
  await expect(project.getByText(/Draft cancelled\. No text was kept\./)).toBeVisible();
  await expect(
    project.getByRole("region", { name: "Recent local drafts" }).getByText("Cancelled"),
  ).toBeVisible();

  expect(externalRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("shows endpoint errors and digest changes with retry", async ({ page }) => {
  const { externalRequests, pageErrors } = monitorErrors(page);
  await page.addInitScript(() => {
    window.localStorage.setItem("writer-copilot.mock-stream-delay-ms", "0");
  });
  const { project, dialog } = await openSettingsFromOverview(page);
  await fillAssistantSettings(dialog, { allow: true });
  await dialog.getByRole("button", { name: "Save settings" }).click();
  await expect(dialog).toBeHidden();
  await showContextPreview(project);

  await page.evaluate(() => {
    window.localStorage.setItem("writer-copilot.mock-local-assistant-fail", "1");
  });
  await project.getByRole("button", { name: "Run local draft" }).click();
  const endpointAlert = project.getByRole("alert");
  await expect(endpointAlert).toContainText("Could not reach the local endpoint");
  await endpointAlert.getByRole("button", { name: "Retry" }).click();
  await expect(project.getByRole("region", { name: "Local draft text" })).toContainText(
    "NOTE: Summarize scope",
  );
  await expect(project.getByRole("region", { name: "Local draft text" })).toBeInViewport();
  await expect(project.getByRole("button", { name: "Dismiss" })).toBeVisible();
  await expect(
    project.getByRole("region", { name: "Recent local drafts" }).getByText("Failed"),
  ).toBeVisible();

  await page.evaluate(() => {
    window.localStorage.setItem("writer-copilot.mock-local-assistant-digest-change", "1");
  });
  await project.getByRole("button", { name: "Run local draft" }).click();
  const digestAlert = project.getByRole("alert");
  await expect(digestAlert).toContainText(/context scope changed after the preview/);
  await digestAlert.getByRole("button", { name: "Retry" }).click();
  await expect(project.getByRole("button", { name: "Dismiss" })).toBeVisible();

  expect(externalRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});
