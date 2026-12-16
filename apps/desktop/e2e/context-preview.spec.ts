import { expect, openDemo, test, type Page } from "./support/fixtures";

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
    if (message.type() === "error") {
      const location = message.location();
      pageErrors.push(`${message.text()} @ ${location.url}:${location.lineNumber}`);
    }
  });
  return { externalRequests, pageErrors };
}

async function openContextPreview(page: Page) {
  await page.getByRole("button", { name: "Project desk" }).click();
  const project = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await expect(project).toBeVisible();
  await project.getByRole("tab", { name: "Review" }).click();
  await project.getByRole("button", { name: "Context preview" }).click();
  await expect(project.getByRole("heading", { name: "Context preview" })).toBeVisible();
  return project;
}

test("previews scoped context locally and updates scope without external requests", async ({
  page,
}) => {
  const { externalRequests, pageErrors } = monitorErrors(page);
  await openDemo(page);
  const project = await openContextPreview(page);

  await expect(project.getByText("No content leaves this device.")).toBeVisible();
  await expect(project.getByRole("heading", { name: "Size and budget" })).toBeVisible();
  await expect(project.getByRole("heading", { name: "Selected scope" })).toBeVisible();
  await expect(project.getByRole("heading", { name: "Included sources" })).toBeVisible();
  await expect(project.getByRole("heading", { name: "Excluded sources" })).toBeVisible();
  await expect(project.getByText(/Digest: [0-9a-f]{64}/)).toBeVisible();
  await expect(project.getByText("The Salt Road · Block 1").first()).toBeVisible();

  await project.getByRole("checkbox", { name: /^Entities/ }).check();
  await project
    .locator("summary")
    .filter({ hasText: /^Entities/ })
    .click();
  await expect(project.getByText(/Ivo Marrow/).first()).toBeVisible();

  await project.getByRole("checkbox", { name: /^The Salt Road/ }).uncheck();
  await project.getByRole("checkbox", { name: /^A Map of Small Lies/ }).check();
  await expect(project.getByText(/Scope: A Map of Small Lies\./)).toBeVisible();
  await expect(project.getByText("A Map of Small Lies · Block 1").first()).toBeVisible();

  await project.getByLabel("Reveal limit", { exact: true }).selectOption("1");
  await expect(project.getByText(/Reveal limit: 1 · Revisions: committed only/)).toBeVisible();

  await project.getByRole("checkbox", { name: /^Style profile/ }).uncheck();
  await expect(project.getByText("Not included by scope.").first()).toBeVisible();

  expect(externalRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("keeps the Review section switcher and preview inside the pane at narrow width", async ({
  page,
}) => {
  await page.setViewportSize({ width: 760, height: 900 });
  await openDemo(page);
  const project = await openContextPreview(page);
  const layout = await project.evaluate((dialog) => {
    const panel = dialog.querySelector("#project-panel-review")
      ?.parentElement as HTMLElement | null;
    const section = dialog.querySelector(
      'section[aria-labelledby="context-preview-heading"]',
    ) as HTMLElement | null;
    if (!panel || !section) throw new Error("Review panel and context preview should exist.");
    const panelRect = panel.getBoundingClientRect();
    const sectionRect = section.getBoundingClientRect();
    return {
      panelOverflowX: panel.scrollWidth - panel.clientWidth,
      panelScrollLeft: panel.scrollLeft,
      sectionOverflowX: section.scrollWidth - section.clientWidth,
      sectionInsidePanel:
        sectionRect.left >= panelRect.left - 1 && sectionRect.right <= panelRect.right + 1,
    };
  });
  expect(layout).toEqual({
    panelOverflowX: 0,
    panelScrollLeft: 0,
    sectionOverflowX: 0,
    sectionInsidePanel: true,
  });
});

test("shows a large-scope warning from committed text without console errors", async ({ page }) => {
  const { externalRequests, pageErrors } = monitorErrors(page);
  await openDemo(page);
  await page.evaluate((key) => {
    const raw = window.localStorage.getItem(key);
    if (!raw) throw new Error("Mock state should exist.");
    const state = JSON.parse(raw) as {
      currentId: string;
      projects: Array<{
        id: string;
        documents: Array<{ id: string; wordCount: number }>;
        revisions: Record<string, Array<{ id: string }>>;
        revisionContent: Record<string, string>;
      }>;
    };
    const project = state.projects.find((entry) => entry.id === state.currentId);
    if (!project) throw new Error("Current project should exist.");
    const document = project.documents[1];
    if (!document) throw new Error("Demo project should have a second chapter.");
    const revision = project.revisions[document.id]?.[0];
    if (!revision) throw new Error("Demo chapter should have a revision.");
    project.revisionContent[revision.id] = JSON.stringify({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "a".repeat(10_000) }],
        },
      ],
    });
    window.localStorage.setItem(key, JSON.stringify(state));
  }, STORAGE_KEY);
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  const project = await openContextPreview(page);
  await project.getByRole("checkbox", { name: /^The Salt Road/ }).uncheck();
  await project.getByRole("checkbox", { name: /^A Map of Small Lies/ }).check();
  await project.getByRole("checkbox", { name: /^Editorial brief/ }).uncheck();
  await expect(project.getByText("Large preview")).toBeVisible();
  await expect(project.getByRole("alert")).toContainText(
    /This preview is large: about \d+ tokens\. Check the target model's context limit before sending\./,
  );
  expect(externalRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});
