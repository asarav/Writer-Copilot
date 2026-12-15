import { createEntity, expect, openDemo, test } from "./support/fixtures";

test("authors, reviews, edits, supersedes, and archives social responses on an event and shows entity history", async ({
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
  await createEntity(page, entities, "Harbour Guild", { kind: "organization" });
  await createEntity(page, entities, "Quay Town", { kind: "location" });
  await entities.getByRole("button", { name: "Close dialog" }).click();

  await page.getByRole("button", { name: "Open scenes and events" }).click();
  const drawer = page.getByRole("dialog", { name: /Scenes & events/i });
  await drawer.getByRole("tab", { name: "Events" }).click();
  await drawer
    .getByRole("button", { name: /The boat returns/ })
    .first()
    .click();
  const actionsBeforeSections = await drawer.evaluate((node) => {
    const section = node.querySelector("section[aria-labelledby='social-responses-heading']");
    const article = section?.closest("article");
    const edit = article
      ? Array.from(article.querySelectorAll("button")).find(
          (button) => button.textContent?.trim() === "Edit",
        )
      : null;
    return Boolean(
      section && edit && edit.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });
  expect(actionsBeforeSections).toBe(true);
  const section = drawer.locator("section[aria-labelledby='social-responses-heading']");
  await expect(section.getByRole("heading", { name: "Social responses" })).toBeVisible();
  await expect(section.getByText(/No social responses yet/)).toBeVisible();

  await section.getByRole("button", { name: "Add response" }).click();
  let dialog = page.getByRole("dialog", { name: "Add a social response." });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Responder label")).toBeFocused();
  await expect(dialog.getByLabel("Event")).toBeDisabled();
  await expect(dialog.getByLabel("Event")).not.toHaveValue("");
  await dialog.getByLabel("Responder entity").selectOption({ label: "Harbour Guild" });
  await dialog.getByLabel("Parent or within entity").selectOption({ label: "Quay Town" });
  await dialog.getByLabel("Responder label").fill("Guild council");
  await dialog.getByLabel("Stance").selectOption("opposed");
  await dialog.getByLabel("Certainty").selectOption("disputed");
  await dialog.getByLabel("Summary").fill("They oppose the harbour closure.");
  await dialog.getByLabel("Affected population").fill("Quay traders");
  await dialog.getByLabel("Incentives").fill("Keep the quay open.");
  await dialog.getByLabel("What they know").fill("The boat returned at dawn.");
  await dialog.getByRole("button", { name: "Add response" }).click();
  await expect(dialog).toHaveCount(0);

  let card = section.getByRole("listitem", {
    name: /Social response from Guild council: They oppose the harbour closure\./,
  });
  await expect(card).toBeVisible();
  await expect(card).toBeFocused();
  await expect(card.getByText("Opposed", { exact: true })).toBeVisible();
  await expect(card.getByText("Disputed", { exact: true })).toBeVisible();

  await card.getByRole("button", { name: "Confirm" }).click();
  await expect(card.getByText("Confirmed", { exact: true })).toBeVisible();
  await expect(card).toBeFocused();

  await card.getByRole("button", { name: "Edit" }).click();
  dialog = page.getByRole("dialog", { name: "Edit social response." });
  await expect(dialog.getByLabel("Responder label")).toBeFocused();
  await dialog.getByLabel("Responder label").fill("Discarded label");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Edit" })).toBeFocused();
  await expect(card.getByText("Guild council")).toBeVisible();

  await card.getByRole("button", { name: "Edit" }).click();
  dialog = page.getByRole("dialog", { name: "Edit social response." });
  await expect(dialog.getByLabel("Responder label")).toBeFocused();
  await dialog.getByLabel("Summary").fill("They split over the closure.");
  await dialog.getByRole("button", { name: "Save response" }).click();
  await expect(dialog).toHaveCount(0);
  card = section.getByRole("listitem", {
    name: /Social response from Guild council: They split over the closure\./,
  });
  await expect(card.getByText("They split over the closure.")).toBeVisible();
  await expect(card.getByText("Unreviewed", { exact: true })).toBeVisible();
  await expect(card).toBeFocused();

  await card.getByRole("button", { name: "Attach" }).click();
  const evidenceDialog = page.getByRole("dialog", { name: "Attach evidence." });
  await evidenceDialog.getByRole("button", { name: "Attach evidence" }).click();
  await expect(evidenceDialog).toHaveCount(0);
  await expect(card.getByText(/The tide went out at dawn/)).toBeVisible();
  await card.getByRole("button", { name: "Remove evidence from The Salt Road" }).click();
  await expect(card.getByText(/The tide went out at dawn/)).toHaveCount(0);

  await card.getByRole("button", { name: "Supersede" }).click();
  dialog = page.getByRole("dialog", { name: "Supersede this social response?" });
  await dialog.getByRole("button", { name: "Supersede response" }).click();
  await expect(card.getByText("Superseded", { exact: true })).toBeVisible();
  await expect(card.getByText("Superseded responses are read-only.")).toBeVisible();
  await expect(card.getByRole("button", { name: "Edit" })).toHaveCount(0);

  await section.getByRole("button", { name: "Add response" }).click();
  dialog = page.getByRole("dialog", { name: "Add a social response." });
  await dialog.getByLabel("Responder label").fill("Town crier");
  await dialog.getByLabel("Summary").fill("They welcome the news.");
  await dialog.getByRole("button", { name: "Add response" }).click();
  await expect(dialog).toHaveCount(0);
  const second = section.getByRole("listitem", { name: /Social response from Town crier/ });
  await expect(second).toBeVisible();
  await second.getByRole("button", { name: "Archive" }).click();
  dialog = page.getByRole("dialog", { name: "Archive this social response?" });
  await dialog.getByRole("button", { name: "Archive response" }).click();
  await expect(section.getByText("Town crier")).toHaveCount(0);
  await expect(section.getByRole("button", { name: "Add response" })).toBeFocused();

  await drawer.getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("button", { name: "Open story entities" }).click();
  const reopened = page.getByRole("dialog", { name: "Entities" });
  await reopened
    .getByRole("button", { name: /^Harbour Guild/ })
    .first()
    .click();
  const entitySocial = reopened.locator(
    "section[aria-labelledby='entity-social-responses-heading']",
  );
  await expect(entitySocial.getByText("Guild council · Harbour Guild")).toBeVisible();
  await expect(entitySocial.getByText("They split over the closure.")).toBeVisible();
  await expect(entitySocial.getByRole("button", { name: "Add response" })).toBeVisible();

  await page.setViewportSize({ width: 760, height: 900 });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  );
  expect(overflow).toBe(false);
  expect(await page.locator("[data-sonner-toast]").count()).toBe(0);
  expect(externalRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});
