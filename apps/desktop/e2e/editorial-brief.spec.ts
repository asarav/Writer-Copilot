import { expect, openDemo, test } from "./support/fixtures";

test("shows an editorial brief on Overview and opens a chapter from it", async ({ page }) => {
  await openDemo(page);
  await page.getByRole("button", { name: "Project desk" }).click();
  const project = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await project.getByRole("tab", { name: "Overview" }).click();

  await expect(project.getByRole("heading", { name: "Editorial brief" })).toBeVisible();
  await expect(project.getByText(/No AI is used, and nothing is rewritten/)).toBeVisible();
  await expect(project.getByText("The Salt Road").first()).toBeVisible();
  await expect(project.getByText("Words", { exact: true })).toBeVisible();

  await project.getByRole("button", { name: "Open chapter A Map of Small Lies" }).click();
  await expect(project).toBeHidden();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue(
    "A Map of Small Lies",
  );
});

test("updates the brief from committed text and sends signal actions to Review", async ({
  page,
}) => {
  await openDemo(page);
  const editor = page.locator(".tiptap");
  await editor.click();
  await editor.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("It was very cold in the harbour.");
  await page.keyboard.press("Control+s");
  await expect(page.getByRole("status")).toContainText(/Revision 2 committed/, {
    timeout: 10_000,
  });

  await page.getByRole("button", { name: "Project desk" }).click();
  const project = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await project.getByRole("tab", { name: "Review" }).click();
  await project.getByRole("button", { name: "Editorial signals" }).click();
  await project.getByRole("button", { name: "Scan committed text" }).click();
  await expect(project.getByRole("status")).toContainText(/Scan complete/i);

  await project.getByRole("tab", { name: "Overview" }).click();
  await expect(project.getByRole("heading", { name: "Editorial brief" })).toBeVisible();
  const openSignals = project.getByRole("button", { name: "Open signals" });
  await expect(openSignals).toBeVisible();
  await expect(project.getByText(/open signal/i).first()).toBeVisible();

  await openSignals.click();
  await expect(project.getByRole("tab", { name: "Review" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(project.getByRole("heading", { name: "Editorial signals" })).toBeVisible();
});
