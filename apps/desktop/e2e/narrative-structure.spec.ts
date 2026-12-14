import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!window.sessionStorage.getItem("writer-copilot.e2e")) {
      window.localStorage.clear();
      window.sessionStorage.setItem("writer-copilot.e2e", "1");
    }
  });
});

async function openNarrativeStructure(page: import("@playwright/test").Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /open demo project/i }).click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue("The Salt Road");
  await page.getByRole("button", { name: "Project health and settings" }).click();
  const dialog = page.getByRole("dialog", { name: "The Cartographer's Daughter" });
  await dialog.getByRole("tab", { name: "Narrative structure" }).click();
  return dialog;
}

test("creates nested frames, changes the default, and archives a frame", async ({ page }) => {
  const dialog = await openNarrativeStructure(page);
  await expect(dialog.getByText("Outer frame")).toBeVisible();

  await dialog.getByRole("button", { name: "Add root frame" }).click();
  let frameDialog = page.getByRole("dialog", { name: "Add a frame." });
  await frameDialog.getByLabel("Label").fill("Mirror world");
  await frameDialog.getByRole("button", { name: "Add frame" }).click();
  await expect(dialog.getByText("Mirror world")).toBeVisible();

  await dialog.getByRole("button", { name: "Add child frame to Mirror world" }).click();
  frameDialog = page.getByRole("dialog", { name: "Add a frame." });
  await frameDialog.getByLabel("Label").fill("Other side");
  await frameDialog.getByLabel("Kind").selectOption("character");
  await frameDialog.getByRole("button", { name: "Add frame" }).click();
  await expect(dialog.getByText("Other side")).toBeVisible();

  await dialog.getByRole("button", { name: "Set Mirror world as default" }).click();
  await expect(dialog.getByRole("button", { name: "Set Mirror world as default" })).toHaveCount(0);

  await dialog.getByRole("button", { name: "Archive Other side" }).click();
  const confirmation = page.getByRole("dialog", { name: "Archive this frame?" });
  await confirmation.getByRole("button", { name: "Archive" }).click();
  await expect(dialog.getByText("Other side")).toHaveCount(0);
});

test("creates a story timeline and a branch", async ({ page }) => {
  const dialog = await openNarrativeStructure(page);
  await expect(dialog.getByText("No timelines yet. Add a story timeline to begin.")).toBeVisible();

  await dialog.getByRole("button", { name: "Add story timeline" }).click();
  let timelineDialog = page.getByRole("dialog", { name: "Add a timeline." });
  await timelineDialog.getByLabel("Label").fill("Main line");
  await timelineDialog.getByRole("button", { name: "Add timeline" }).click();
  await expect(dialog.getByText("Main line")).toBeVisible();

  await dialog.getByRole("button", { name: "Add branch under Main line" }).click();
  timelineDialog = page.getByRole("dialog", { name: "Add a timeline." });
  await timelineDialog.getByLabel("Label").fill("What if");
  await timelineDialog.getByRole("button", { name: "Add timeline" }).click();
  await expect(dialog.getByText("What if")).toBeVisible();

  await dialog.getByRole("button", { name: "Archive What if" }).click();
  const confirmation = page.getByRole("dialog", { name: "Archive this timeline?" });
  await confirmation.getByRole("button", { name: "Archive" }).click();
  await expect(dialog.getByText("What if")).toHaveCount(0);
});
