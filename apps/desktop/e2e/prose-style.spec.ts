import { expect, openDemo, test, type Page } from "./support/fixtures";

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

test("scans cliché and repetition signals and runs the prose/style template into cited notes", async ({
  page,
}) => {
  const { external, errors } = monitor(page);
  await page.addInitScript(() => {
    window.localStorage.setItem("writer-copilot.mock-stream-delay-ms", "0");
  });
  await openDemo(page);
  const editor = page.locator(".tiptap");
  await editor.click();
  await editor.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("At the end of the day, the lanterns glowed along the old quay.");
  await page.keyboard.press("Enter");
  await page.keyboard.type("The lanterns glowed along the old quay while the tide turned.");
  await page.keyboard.press("Enter");
  await page.keyboard.type("She watched the lanterns glowed along the old quay from the hill.");
  await page.keyboard.press("Control+s");
  await expect(page.getByRole("status")).toContainText(/Revision 2 committed/, {
    timeout: 10_000,
  });

  await page.getByRole("button", { name: "Project desk" }).click();
  const project = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await expect(project).toBeVisible();
  await project.getByRole("tab", { name: "Review" }).click();
  await project.getByRole("button", { name: "Editorial signals" }).click();
  await project.getByRole("button", { name: "Scan committed text" }).click();
  await expect(project.getByRole("status")).toContainText(/Scan complete/i);
  await expect(
    project.getByRole("listitem").filter({ hasText: "Possible cliché phrase" }).first(),
  ).toBeVisible();
  await expect(
    project.getByRole("listitem").filter({ hasText: "Repeated phrase" }).first(),
  ).toBeVisible();

  await project.getByRole("tab", { name: "Overview" }).click();
  await project.getByRole("button", { name: /Local assistant settings/ }).click();
  const settings = page.getByRole("dialog", { name: "Local assistant" });
  await settings.getByRole("checkbox", { name: "Turn on the local assistant" }).check();
  await settings.getByLabel("Local endpoint").fill(ENDPOINT);
  await settings.getByLabel("Model name").fill(MODEL);
  await settings.getByRole("checkbox", { name: "Allow in this project" }).check();
  await settings.getByRole("button", { name: "Save settings" }).click();
  await expect(settings).toBeHidden();

  await project.getByRole("tab", { name: "Review" }).click();
  await project.getByRole("button", { name: "Context preview" }).click();
  const template = project.getByLabel("Draft template");
  await template.selectOption("check_prose_style");
  await expect(project.locator("#local-draft-template-description")).toContainText(
    "Look for possible clichés, voice or point-of-view drift",
  );
  await project.getByRole("button", { name: "Run local draft" }).click();
  await expect(project.getByRole("region", { name: "Local draft text" })).toContainText(
    "NOTE: Check prose and style",
  );
  await project.getByRole("button", { name: "View advisory notes" }).click();
  await expect(project.getByRole("heading", { name: "Advisory notes", level: 3 })).toBeVisible();
  await expect(project.getByText(/Check prose and style · template v3/).first()).toBeVisible();
  await expect(project.getByRole("button", { name: /apply|insert/i })).toHaveCount(0);

  expect(external).toEqual([]);
  expect(errors).toEqual([]);
});
