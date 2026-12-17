import { expect, openDemo, test } from "./support/fixtures";

test("returns focus to the New project button after Escape", async ({ page }) => {
  await page.goto("/");
  const newProject = page.getByRole("button", { name: /new project/i });
  await newProject.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(newProject).toBeFocused();
});

test("creates a project at 760px without a toast covering the next dialog", async ({ page }) => {
  await page.setViewportSize({ width: 760, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: /new project/i }).click();
  const create = page.getByRole("dialog", { name: "Give the work a name." });
  await create.getByLabel("Project name").fill("Quiet Harbour Book");
  await create.getByLabel("Project location").fill("~");
  await create.getByRole("button", { name: "Create project" }).click();
  await expect(create).toBeHidden();
  await expect(page.getByText(/This project is empty/)).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);

  await page.getByRole("button", { name: "Project desk" }).click();
  const project = page.getByRole("dialog", { name: "Quiet Harbour Book" });
  await expect(project).toBeVisible();
  await project.getByRole("button", { name: "Terms" }).click();
  const terms = page.getByRole("dialog", { name: "Terms" });
  await expect(terms).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
});

test("shows icon action labels on hover at 760px", async ({ page }) => {
  await page.setViewportSize({ width: 760, height: 900 });
  await openDemo(page);
  const entities = page.getByRole("button", { name: "Open Entities" });
  await expect(entities).toBeVisible();
  await expect(entities).toHaveAttribute("data-tooltip", /Entities/);
  await entities.hover();
  await expect
    .poll(() => entities.evaluate((element) => getComputedStyle(element, "::after").display))
    .toBe("block");
  expect(
    await entities.evaluate((element) => getComputedStyle(element, "::after").content),
  ).toContain("Entities");
  const placement = await entities.evaluate((element) => {
    const style = getComputedStyle(element, "::after");
    const width = parseFloat(style.width);
    const height = parseFloat(style.height);
    const left = parseFloat(style.left);
    const top = parseFloat(style.top);
    const header = element.closest("header")!.getBoundingClientRect();
    const toolbar = document
      .querySelector("button[aria-label='Bold']")!
      .parentElement!.parentElement!.getBoundingClientRect();
    return {
      tooltip: { left: left - width / 2, right: left + width / 2, top, bottom: top + height },
      header: { top: header.top, bottom: header.bottom },
      toolbar: { top: toolbar.top, bottom: toolbar.bottom },
    };
  });
  expect(placement.tooltip.top).toBeGreaterThanOrEqual(placement.header.top);
  expect(placement.tooltip.bottom).toBeLessThanOrEqual(placement.header.bottom);
  expect(placement.tooltip.bottom).toBeLessThanOrEqual(placement.toolbar.top);
  expect(placement.tooltip.left).toBeGreaterThanOrEqual(0);
  expect(placement.tooltip.right).toBeLessThanOrEqual(760);
});

test("opens the demo project, autosaves, commits, and shows history", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: /Write the thing/i })).toBeVisible();
  await page.getByRole("button", { name: /open demo project/i }).click();

  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await expect(page.getByText("52 words · edits save as a local recovery draft")).toBeVisible();

  const editor = page.locator(".tiptap");
  await editor.click();
  await editor.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("The lighthouse keeper was waiting with two cups of tea.");

  await expect(page.getByRole("status")).toContainText(/Draft saved/, { timeout: 10_000 });

  await page.keyboard.press("Control+s");
  await expect(page.getByRole("status")).toContainText(/Revision 2 committed/, {
    timeout: 10_000,
  });

  await page.getByRole("button", { name: /open history and snapshots/i }).click();
  const history = page.getByRole("dialog");
  await expect(history).toBeVisible();
  await expect(history.getByText("Committed by hand").first()).toBeVisible();
  await expect(history.getByText("Rev 2", { exact: true })).toBeVisible();
  await expect(history.getByText("Rev 1", { exact: true })).toBeVisible();

  await history.getByRole("button", { name: /rev 1/i }).click();
  await expect(history.getByText(/Against the open editor/)).toBeVisible();
});

test("saves a draft to history with the visible Save revision button", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");

  const editor = page.locator(".tiptap");
  await editor.click();
  await editor.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("A visible save action keeps this line in history.");
  await expect(page.getByRole("status")).toContainText(/Draft saved/, { timeout: 10_000 });

  await page.getByRole("button", { name: "Save revision" }).click();
  await expect(page.getByRole("status")).toContainText(/Revision 2 committed/, {
    timeout: 10_000,
  });
  await expect(page.getByRole("button", { name: "Save revision" })).toBeHidden();
});

test("creates a snapshot and restores an earlier one without losing history", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");

  await page.getByRole("button", { name: /open history and snapshots/i }).click();
  const history = page.getByRole("dialog");
  await expect(history).toBeVisible();

  await history.getByLabel("Snapshot name").fill("Before the lighthouse");
  await history.getByRole("button", { name: /^Snapshot$/ }).click();
  await expect(history.getByText("Before the lighthouse")).toBeVisible();

  await history.getByRole("button", { name: /^Close dialog$/ }).click();
  await expect(history).toBeHidden();

  const editor = page.locator(".tiptap");
  await editor.click();
  await editor.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("An abandoned sentence.");
  await page.keyboard.press("Control+s");
  await expect(page.getByRole("status")).toContainText(/Revision 2 committed/, {
    timeout: 10_000,
  });

  await page.getByRole("button", { name: /open history and snapshots/i }).click();
  await expect(history.getByText("Before the lighthouse")).toBeVisible();
  await history
    .getByRole("listitem")
    .filter({ hasText: "Before the lighthouse" })
    .getByRole("button", { name: /restore/i })
    .click();
  await expect(history.getByText(/Restore “Before the lighthouse”\?/)).toBeVisible();
  await history.getByRole("button", { name: /restore snapshot/i }).click();

  await expect(page.getByText(/Snapshot restored as a new revision/i)).toBeVisible();
  await expect(page.getByRole("status")).toContainText(/Revision 3/, { timeout: 10_000 });
});

test("persists a recovery draft across a reload", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");

  const editor = page.locator(".tiptap");
  await editor.click();
  await editor.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("A line written just before the lights went out.");
  await expect(page.getByRole("status")).toContainText(/Draft saved/, { timeout: 10_000 });

  await page.reload();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await expect(page.getByText(/Recovered text from an unfinished session/i)).toBeVisible();
  await expect(page.locator(".tiptap")).toContainText(/just before the lights went out/i);
});
