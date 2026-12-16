import { expect, openDemo, test, type Locator, type Page } from "./support/fixtures";

async function openSearch(page: Page): Promise<Locator> {
  await page.getByRole("button", { name: "Search manuscript" }).first().click();
  const dialog = page.getByRole("dialog", { name: /search the manuscript/i });
  await expect(dialog).toBeVisible();
  return dialog;
}

async function settle(locator: Locator): Promise<void> {
  await locator.evaluate((node) =>
    Promise.allSettled(
      node.getAnimations({ subtree: true }).map((animation) => animation.finished),
    ),
  );
}

test("offers literal matching options and updates result counts", async ({ page }) => {
  await openDemo(page);
  const search = await openSearch(page);
  const input = search.getByLabel("Search manuscript");

  await input.fill("harbour");
  await expect(search.getByText(/1 result/)).toBeVisible();
  await expect(search.getByRole("button", { name: /open a map of small lies/i })).toBeVisible();

  await input.fill("wider harbour");
  await expect(search.getByText(/1 result/)).toBeVisible();
  await search.getByRole("button", { name: "Exact phrase" }).click();
  await expect(search.getByRole("button", { name: "Exact phrase" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(search.getByText("Nothing in the committed pages.")).toBeVisible();
  await search.getByRole("button", { name: "Exact phrase" }).click();

  await input.fill("arb");
  await expect(search.getByRole("button", { name: /open a map of small lies/i })).toBeVisible();
  await search.getByRole("button", { name: "Whole word" }).click();
  await expect(search.getByText("Nothing in the committed pages.")).toBeVisible();
  await search.getByRole("button", { name: "Whole word" }).click();

  await input.fill("Harbour");
  await expect(search.getByRole("button", { name: /open a map of small lies/i })).toBeVisible();
  await search.getByRole("button", { name: "Match case" }).click();
  await expect(search.getByText("Nothing in the committed pages.")).toBeVisible();
  await search.getByRole("button", { name: "Match case" }).click();
  await expect(search.getByRole("button", { name: /open a map of small lies/i })).toBeVisible();
});

test("filters passages by linked records", async ({ page }) => {
  await openDemo(page);
  const search = await openSearch(page);
  const input = search.getByLabel("Search manuscript");

  await input.fill("map");
  await expect(search.getByText(/2 results/)).toBeVisible();
  await expect(search.getByRole("button", { name: /open a map of small lies/i })).toHaveCount(2);

  const scenes = search.getByRole("button", { name: "Scenes" });
  await scenes.click();
  await expect(scenes).toHaveAttribute("aria-pressed", "true");
  await expect(search.getByText("Nothing in the committed pages.")).toBeVisible();
  await scenes.click();
  await expect(search.getByRole("button", { name: /open a map of small lies/i })).toHaveCount(2);

  await input.fill("tide");
  await expect(search.getByText(/1 result/)).toBeVisible();
  await scenes.click();
  const tideResult = search.getByRole("button", { name: /open the salt road, block 1/i });
  await expect(tideResult).toBeVisible();
  await expect(tideResult).toContainText("Scene");

  await search.getByRole("button", { name: "Mentions" }).click();
  await expect(search.getByText("Nothing in the committed pages.")).toBeVisible();
  await search.getByRole("button", { name: "Reset options" }).first().click();
  await expect(search.getByRole("button", { name: /open the salt road, block 1/i })).toBeVisible();
});

test("opens from the keyboard and restores query and options after a jump", async ({ page }) => {
  await openDemo(page);
  const trigger = page.getByRole("button", { name: "Search manuscript" }).first();
  await trigger.focus();
  await page.keyboard.press("Enter");
  const search = page.getByRole("dialog", { name: /search the manuscript/i });
  await expect(search).toBeVisible();
  const input = search.getByLabel("Search manuscript");
  await expect(input).toBeFocused();

  await input.fill("harbour");
  await search.getByLabel("Revision scope").selectOption("all");
  await search.getByRole("button", { name: "Whole word" }).click();
  const result = search.getByRole("button", { name: /open a map of small lies/i });
  await expect(result).toBeVisible();
  await result.focus();
  await page.keyboard.press("Enter");

  await expect(search).toBeHidden();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue(
    "A Map of Small Lies",
  );
  await expect
    .poll(() => page.evaluate(() => window.getSelection()?.toString() ?? ""))
    .toBe("harbour");

  const toast = page.locator("[data-sonner-toast]").filter({ hasText: "Source opened." });
  await toast.getByRole("button", { name: "Back to search" }).click();
  await expect(search).toBeVisible();
  await expect(input).toHaveValue("harbour");
  await expect(search.getByLabel("Revision scope")).toHaveValue("all");
  await expect(search.getByRole("button", { name: "Whole word" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(search.getByRole("button", { name: /open a map of small lies/i })).toBeVisible();
});

test("opens historical results in a read-only source dialog", async ({ page }) => {
  await openDemo(page);
  const editor = page.locator(".tiptap");
  await editor.click();
  await editor.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("The harbour held its breath.");
  await page.keyboard.press("Control+s");
  await expect(page.getByRole("status")).toContainText(/Revision 2 committed/, {
    timeout: 10_000,
  });

  await editor.click();
  await editor.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("The road went inland.");
  await page.keyboard.press("Control+s");
  await expect(page.getByRole("status")).toContainText(/Revision 3 committed/, {
    timeout: 10_000,
  });

  const search = await openSearch(page);
  await search.getByLabel("Search manuscript").fill("harbour");
  await search.getByLabel("Revision scope").selectOption("historical");
  await expect(search.getByText(/1 result/)).toBeVisible();

  const result = search.getByRole("button", { name: /open the salt road, revision 2/i });
  await expect(result).toBeVisible();
  await expect(search.getByText(/Earlier · revision 2/)).toBeVisible();
  await result.click();

  await expect(search).toBeHidden();
  const dialog = page.getByRole("dialog", { name: "The Salt Road" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/Earlier revision 2 · current revision is 3/)).toBeVisible();
  await expect(dialog.getByRole("note")).toContainText(
    /committed history, not the current manuscript/,
  );
  await expect(dialog.locator("mark").first()).toHaveText("harbour");
  await expect(dialog.getByText("Read-only. Your manuscript is unchanged.")).toBeVisible();
  await expect(dialog.getByRole("textbox")).toHaveCount(0);
  await expect(page.locator("#document-title")).toHaveValue("The Salt Road");
  await expect(page.getByText("Rev 3", { exact: true })).toBeVisible();

  await dialog.getByRole("button", { name: "Back to search" }).click();
  await expect(dialog).toBeHidden();
  await expect(search).toBeVisible();
  await expect(search.getByLabel("Search manuscript")).toHaveValue("harbour");
  await expect(search.getByLabel("Revision scope")).toHaveValue("historical");
});

test("explains a stale current result after committing pending edits", async ({ page }) => {
  await page.setViewportSize({ width: 760, height: 900 });
  await openDemo(page);
  const sidebar = page.getByRole("navigation", { name: "Manuscript" });
  await sidebar.getByRole("button").filter({ hasText: "A Map of Small Lies" }).first().click();
  await expect(page.getByRole("textbox", { name: "Chapter title" })).toHaveValue(
    "A Map of Small Lies",
  );

  const editor = page.locator(".tiptap");
  await editor.click();
  await editor.press("End");
  await page.keyboard.type(" Changed.");

  const search = await openSearch(page);
  await search.getByLabel("Search manuscript").fill("harbour");
  await expect(search.getByText(/1 result/)).toBeVisible();
  const result = search.getByRole("button", { name: /open a map of small lies/i });
  await result.click();

  await expect(search).toBeHidden();
  const dialog = page.getByRole("dialog", { name: "A Map of Small Lies" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/The chapter changed since this search ran/)).toBeVisible();
  await expect(
    dialog.getByText(/Showing revision 1 from the search result; the chapter is now revision 2/),
  ).toBeVisible();
  await expect(dialog.locator("mark").first()).toHaveText("harbour");
  await expect(dialog.getByRole("button", { name: "Back to search" })).toBeVisible();
  const close = dialog.getByRole("button", { name: "Close", exact: true });
  await expect(close).toBeVisible();
  await settle(dialog);
  const box = await dialog.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(760);
  expect(box!.y + box!.height).toBeLessThanOrEqual(900);

  await close.click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("status")).toContainText(/Revision 2 committed/);
  await expect(editor).toContainText("Changed.");
});

test("fits the search dialog at three window sizes with a visible footer", async ({ page }) => {
  await openDemo(page);
  for (const [width, height] of [
    [1440, 1000],
    [1280, 800],
    [760, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    const search = await openSearch(page);
    await search.getByLabel("Search manuscript").fill("harbour");
    await expect(search.getByText(/1 result/)).toBeVisible();
    await expect(search.getByRole("button", { name: /open a map of small lies/i })).toBeVisible();
    await expect(search.getByRole("button", { name: "Rebuild index" })).toBeVisible();
    await settle(search);

    const box = await search.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    expect(box!.y + box!.height).toBeLessThanOrEqual(height);
    const pageOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(pageOverflow).toBeLessThanOrEqual(0);
    const dialogOverflow = await search.evaluate((node) => node.scrollWidth - node.clientWidth);
    expect(dialogOverflow).toBeLessThanOrEqual(1);
    await page.keyboard.press("Escape");
    await expect(search).toBeHidden();
  }
});
