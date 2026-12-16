import { expect, test } from "./support/fixtures";

test("returns focus to the New project button after Escape", async ({ page }) => {
  await page.goto("/");
  const newProject = page.getByRole("button", { name: /new project/i });
  await newProject.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(newProject).toBeFocused();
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
