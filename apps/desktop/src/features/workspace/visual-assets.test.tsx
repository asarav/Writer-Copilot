import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { EntitySummary } from "@writer-copilot/contracts";
import { mockInvoke } from "@/lib/mock/mock-backend";
import { VISUAL_SAMPLE_IMAGES } from "@/lib/visual-sample-images";
import { VisualAssetsView } from "@/features/workspace/visual-assets-view";

function renderVisuals() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <VisualAssetsView />
    </QueryClientProvider>,
  );
}

async function createEntity(name: string): Promise<EntitySummary> {
  return (await mockInvoke("create_entity", {
    input: { name, kind: "character", description: "Test entity." },
  })) as EntitySummary;
}

async function expectCard(name: string) {
  return await screen.findByRole("listitem", { name: `Visual asset: ${name}` });
}

async function expectDialogText(dialog: HTMLElement, text: string) {
  await waitFor(() => {
    expect(within(dialog).getAllByText(text).length).toBeGreaterThan(0);
  });
}

beforeEach(async () => {
  localStorage.clear();
  await mockInvoke("open_project", {
    path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
  });
});

describe("VisualAssetsView", () => {
  it("shows seeded assets with separate canon and rights badges and filters with counts", async () => {
    const user = userEvent.setup();
    renderVisuals();

    expect(await screen.findByRole("heading", { name: "Visuals" })).toBeInTheDocument();
    const chart = await expectCard("Chart of the missing road");
    const mara = await expectCard("Mara at the tideline");
    const house = await expectCard("The house that moved");
    expect(screen.getAllByRole("listitem")).toHaveLength(3);

    expect(within(chart).getByText("Canon: Reference")).toBeInTheDocument();
    expect(within(chart).getByText("Rights: Unreviewed")).toBeInTheDocument();
    expect(within(mara).getByText("Canon: Approved")).toBeInTheDocument();
    expect(within(mara).getByText("Rights: Cleared for publication")).toBeInTheDocument();
    expect(within(house).getByText("Canon: Candidate")).toBeInTheDocument();
    expect(within(house).getByText("Rights: Not cleared")).toBeInTheDocument();

    const typeFilters = screen.getByRole("group", { name: "Filter visual assets by type" });
    const canonFilters = screen.getByRole("group", {
      name: "Filter visual assets by canon status",
    });
    expect(within(typeFilters).getByRole("button", { name: "All types · 3" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(typeFilters).getByRole("button", { name: "Map · 1" })).toBeInTheDocument();
    expect(within(canonFilters).getByRole("button", { name: "All statuses · 3" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(canonFilters).getByRole("button", { name: "Published · 0" })).toBeInTheDocument();

    await user.click(within(typeFilters).getByRole("button", { name: "Map · 1" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("listitem", { name: "Visual asset: Mara at the tideline" }),
      ).not.toBeInTheDocument(),
    );
    expect(await expectCard("Chart of the missing road")).toBeInTheDocument();
    expect(screen.getByText("Showing 1 of 3 visual assets")).toBeInTheDocument();

    await user.click(within(canonFilters).getByRole("button", { name: "Candidate · 1" }));
    expect(await screen.findByText("No visual assets match these filters.")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Reset filters" })).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(await expectCard("Mara at the tideline")).toBeInTheDocument();
    expect(await expectCard("The house that moved")).toBeInTheDocument();
    expect(within(typeFilters).getByRole("button", { name: "All types · 3" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("shows an empty state for a new project and returns focus after cancel", async () => {
    const user = userEvent.setup();
    await mockInvoke("create_project", {
      input: { name: "Visual test project", parentDirectory: "~" },
    });
    renderVisuals();

    expect(await screen.findByText("No visual assets yet.")).toBeInTheDocument();
    const addFirst = screen.getByRole("button", { name: "Add your first visual" });
    await user.click(addFirst);
    const dialog = await screen.findByRole("dialog", { name: "Add a visual asset." });
    await waitFor(() => expect(within(dialog).getByLabelText("Title")).toHaveFocus());
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await waitFor(() => expect(addFirst).toHaveFocus());
  });

  it("validates, imports with a sample image, links an entity, and supports Ctrl+Enter save", async () => {
    const user = userEvent.setup();
    const entity = await createEntity("Mara Venn");
    renderVisuals();
    await expectCard("Chart of the missing road");

    const addButton = screen.getByRole("button", { name: "Add visual" });
    await user.click(addButton);
    const dialog = await screen.findByRole("dialog", { name: "Add a visual asset." });
    await waitFor(() => expect(within(dialog).getByLabelText("Title")).toHaveFocus());
    expect(within(dialog).getByRole("button", { name: "Add visual" })).toBeDisabled();

    await user.keyboard("{Control>}{Enter}{/Control}");
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      /Choose an image file before adding a visual asset/,
    );

    await user.click(
      within(dialog).getByRole("button", {
        name: `Use sample image ${VISUAL_SAMPLE_IMAGES[1]!.name}`,
      }),
    );
    expect(within(dialog).getByAltText("Selected image preview")).toBeInTheDocument();
    const titleInput = within(dialog).getByLabelText("Title");
    expect(titleInput).toHaveAttribute("aria-required", "true");
    expect(titleInput).toHaveAccessibleDescription("Required");
    await user.clear(titleInput);
    await user.type(titleInput, "Harbour at dusk");
    await user.selectOptions(within(dialog).getByLabelText("Type"), "scene");
    await user.type(within(dialog).getByLabelText("Alt text"), "A dark harbour under a red sky.");
    await user.type(
      within(dialog).getByLabelText("Description"),
      "Lighting study for the opening.",
    );
    await user.type(within(dialog).getByLabelText("Creator"), "Test Studio");
    await user.type(within(dialog).getByLabelText("Source URL"), "https://studio.example/harbour");
    await user.type(within(dialog).getByLabelText("Attribution"), "Commissioned study");
    await user.type(within(dialog).getByLabelText("License"), "Project license");
    await user.type(within(dialog).getByLabelText("Restrictions"), "No standalone reuse.");

    const entityButton = await within(dialog).findByRole("button", { name: "Mara Venn" });
    await user.click(entityButton);
    const selected = within(dialog).getByRole("list", { name: "Selected linked entities" });
    expect(within(selected).getByText("Character · Mara Venn")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Add visual" })).toBeEnabled();

    await user.keyboard("{Control>}{Enter}{/Control}");
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    const card = await expectCard("Harbour at dusk");
    expect(within(card).getByText("Scene")).toBeInTheDocument();
    expect(within(card).getByText("Canon: Reference")).toBeInTheDocument();
    expect(within(card).getByText("Rights: Unreviewed")).toBeInTheDocument();
    expect(within(card).getByText(`Character · ${entity.name}`)).toBeInTheDocument();
    await waitFor(() => expect(addButton).toHaveFocus());

    await user.click(within(card).getByRole("button", { name: "View details" }));
    const detail = await screen.findByRole("dialog", { name: "Harbour at dusk" });
    expect(within(detail).getByAltText("A dark harbour under a red sky.")).toBeInTheDocument();
    expect(within(detail).getByText("Test Studio")).toBeInTheDocument();
    expect(within(detail).getByRole("link", { name: /studio\.example\/harbour/ })).toHaveAttribute(
      "href",
      "https://studio.example/harbour",
    );
    expect(within(detail).getByText(`Character · ${entity.name}`)).toBeInTheDocument();
  });

  it("preserves publication rights on metadata edits and resets them when provenance changes", async () => {
    const user = userEvent.setup();
    renderVisuals();
    let card = await expectCard("Mara at the tideline");
    expect(within(card).getByText("Rights: Cleared for publication")).toBeInTheDocument();

    await user.click(within(card).getByRole("button", { name: "Edit" }));
    let dialog = await screen.findByRole("dialog", { name: "Edit visual asset." });
    await waitFor(() => expect(within(dialog).getByLabelText("Title")).toHaveFocus());
    await user.clear(within(dialog).getByLabelText("Title"));
    await user.type(within(dialog).getByLabelText("Title"), "Mara at the tideline revised");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());

    card = await expectCard("Mara at the tideline revised");
    expect(within(card).getByText("Rights: Cleared for publication")).toBeInTheDocument();
    await waitFor(() => expect(within(card).getByRole("button", { name: "Edit" })).toHaveFocus());

    await user.click(within(card).getByRole("button", { name: "Edit" }));
    dialog = await screen.findByRole("dialog", { name: "Edit visual asset." });
    const licenseInput = within(dialog).getByLabelText("License");
    await user.clear(licenseInput);
    await user.type(licenseInput, "Extended project license");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());

    card = await expectCard("Mara at the tideline revised");
    await waitFor(() => expect(within(card).getByText("Rights: Unreviewed")).toBeInTheDocument());
    expect(within(card).getByText("Canon: Approved")).toBeInTheDocument();
  });

  it("replaces entity links on edit and removes archived links when saving", async () => {
    const user = userEvent.setup();
    const first = await createEntity("Tomas");
    const second = await createEntity("Ines");
    await mockInvoke("import_visual_asset", {
      input: {
        path: VISUAL_SAMPLE_IMAGES[0]!.dataUrl,
        title: "Linked study",
        assetType: "character",
        description: "",
        altText: null,
        sourceUrl: null,
        creator: null,
        attribution: null,
        license: null,
        restrictions: null,
        entityIds: [first.id],
      },
    });
    const firstRender = renderVisuals();
    let card = await expectCard("Linked study");
    expect(within(card).getByText("Character · Tomas")).toBeInTheDocument();

    await user.click(within(card).getByRole("button", { name: "Edit" }));
    let dialog = await screen.findByRole("dialog", { name: "Edit visual asset." });
    const entitiesGroup = await within(dialog).findByRole("group", { name: "Story entities" });
    await user.click(within(entitiesGroup).getByRole("button", { name: "Tomas" }));
    await user.click(within(entitiesGroup).getByRole("button", { name: "Ines" }));
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    card = await expectCard("Linked study");
    await waitFor(() => expect(within(card).getByText("Character · Ines")).toBeInTheDocument());
    expect(within(card).queryByText("Character · Tomas")).not.toBeInTheDocument();

    await mockInvoke("archive_entity", { entityId: second.id });
    firstRender.unmount();
    renderVisuals();
    card = await expectCard("Linked study");
    expect(within(card).getByText("Character · Ines (archived)")).toBeInTheDocument();

    await user.click(within(card).getByRole("button", { name: "Edit" }));
    dialog = await screen.findByRole("dialog", { name: "Edit visual asset." });
    expect(
      within(dialog).getByText(/Archived links are removed when you save/),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("list", { name: "Archived linked entities" }),
    ).toHaveTextContent("Character · Ines (archived)");
    await user.clear(within(dialog).getByLabelText("Title"));
    await user.type(within(dialog).getByLabelText("Title"), "Linked study saved");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    card = await expectCard("Linked study saved");
    expect(within(card).getByText("No linked story entities.")).toBeInTheDocument();
    expect(within(card).queryByText(/Ines/)).not.toBeInTheDocument();
  });

  it("gates canon and publication actions, confirms supersede, and locks the record", async () => {
    const user = userEvent.setup();
    renderVisuals();
    let card = await expectCard("Chart of the missing road");
    await user.click(within(card).getByRole("button", { name: "View details" }));
    const detail = await screen.findByRole("dialog", { name: "Chart of the missing road" });
    await waitFor(() =>
      expect(
        within(detail).getByRole("heading", { name: "Chart of the missing road" }),
      ).toHaveFocus(),
    );

    expect(within(detail).getByRole("button", { name: "Mark production ready" })).toBeDisabled();
    expect(within(detail).getByRole("button", { name: "Mark published" })).toBeDisabled();
    expect(
      within(detail).getByText(
        "Approve the visual asset as canon to unlock Production ready and Published.",
      ),
    ).toBeInTheDocument();

    await user.click(within(detail).getByRole("button", { name: "Clear for publication" }));
    await expectDialogText(detail, "Rights: Cleared for publication");
    expect(within(detail).getAllByText("Canon: Reference").length).toBeGreaterThan(0);

    await user.click(within(detail).getByRole("button", { name: "Approve as canon" }));
    await expectDialogText(detail, "Canon: Approved");
    expect(within(detail).getByRole("button", { name: "Mark published" })).toBeEnabled();

    await user.type(
      within(detail).getByLabelText("Publication rights note (optional)"),
      "Signed licence on file.",
    );
    await user.click(within(detail).getByRole("button", { name: "Clear for publication" }));
    await expectDialogText(detail, "Rights: Cleared for publication");
    await user.click(within(detail).getByRole("button", { name: "Mark published" }));
    await expectDialogText(detail, "Canon: Published");
    expect(within(detail).getByRole("button", { name: "Not cleared" })).toBeDisabled();
    expect(
      within(detail).getByText(
        "Move the lifecycle out of Published before changing publication rights.",
      ),
    ).toBeInTheDocument();

    await user.click(within(detail).getByRole("button", { name: "Supersede visual asset" }));
    let confirm = await screen.findByRole("dialog", { name: "Supersede visual asset?" });
    await user.keyboard("{Escape}");
    await waitFor(() => expect(confirm).not.toBeInTheDocument());
    expect(detail).toBeInTheDocument();

    await user.click(within(detail).getByRole("button", { name: "Supersede visual asset" }));
    confirm = await screen.findByRole("dialog", { name: "Supersede visual asset?" });
    await user.click(within(confirm).getByRole("button", { name: "Supersede" }));
    await waitFor(() => expect(confirm).not.toBeInTheDocument());
    await waitFor(() =>
      expect(
        within(detail).getByText(/Superseded visual assets are read-only/),
      ).toBeInTheDocument(),
    );
    await expectDialogText(detail, "Canon: Superseded");
    expect(within(detail).queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    await waitFor(() =>
      expect(
        within(detail).getByRole("heading", { name: "Chart of the missing road" }),
      ).toHaveFocus(),
    );

    await user.click(within(detail).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(detail).not.toBeInTheDocument());
    card = await expectCard("Chart of the missing road");
    expect(within(card).getByText("Canon: Superseded")).toBeInTheDocument();
    expect(within(card).getByText("Superseded · read-only")).toBeInTheDocument();
    expect(within(card).queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
  });

  it("searches linked entities and provenance, filters rights with counts, and resets all filters", async () => {
    const user = userEvent.setup();
    await mockInvoke("create_project", {
      input: { name: "Visual search project", parentDirectory: "~" },
    });
    const entity = await createEntity("Mara Venn");
    const importAsset = async (title: string, fields: Record<string, unknown>) =>
      (await mockInvoke("import_visual_asset", {
        input: {
          path: VISUAL_SAMPLE_IMAGES[0]!.dataUrl,
          title,
          assetType: "character",
          description: "",
          altText: null,
          sourceUrl: null,
          creator: null,
          attribution: null,
          license: null,
          restrictions: null,
          entityIds: [],
          ...fields,
        },
      })) as { id: string };
    const map = await importAsset("Chart of the missing road", {
      assetType: "map",
      description: "Tracing the road inland.",
      creator: "Ink & Salt Studio",
    });
    const linked = await importAsset("Linked harbour study", {
      description: "Foggy pier at dawn.",
      creator: "Ink & Salt Studio",
      entityIds: [entity.id],
    });
    const house = await importAsset("The house that moved", {
      assetType: "environment",
      description: "Tide line and lit windows.",
    });
    await mockInvoke("review_visual_asset_publication", {
      input: { assetId: linked.id, status: "approved", note: null },
    });
    await mockInvoke("review_visual_asset_publication", {
      input: { assetId: house.id, status: "notApproved", note: null },
    });
    renderVisuals();
    await expectCard("Chart of the missing road");
    expect(screen.getAllByRole("listitem", { name: /^Visual asset:/ })).toHaveLength(3);

    const search = screen.getByLabelText("Search");
    const rightsFilters = screen.getByRole("group", {
      name: "Filter visual assets by publication rights",
    });
    expect(within(rightsFilters).getByRole("button", { name: "All rights · 3" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      within(rightsFilters).getByRole("button", { name: "Unreviewed · 1" }),
    ).toBeInTheDocument();
    expect(
      within(rightsFilters).getByRole("button", { name: "Cleared for publication · 1" }),
    ).toBeInTheDocument();
    expect(
      within(rightsFilters).getByRole("button", { name: "Not cleared · 1" }),
    ).toBeInTheDocument();

    await user.type(search, "Mara Venn");
    expect(await expectCard("Linked harbour study")).toBeInTheDocument();
    expect(
      screen.queryByRole("listitem", { name: "Visual asset: Chart of the missing road" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Showing 1 of 3 visual assets")).toBeInTheDocument();
    await user.clear(search);

    await user.type(search, "road inland");
    expect(await expectCard("Chart of the missing road")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem", { name: /^Visual asset:/ })).toHaveLength(1);
    await user.clear(search);

    await user.type(search, "Ink & Salt Studio");
    expect(await expectCard("Chart of the missing road")).toBeInTheDocument();
    expect(await expectCard("Linked harbour study")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem", { name: /^Visual asset:/ })).toHaveLength(2);
    await user.clear(search);

    const typeFilters = screen.getByRole("group", { name: "Filter visual assets by type" });
    await user.click(within(rightsFilters).getByRole("button", { name: "Unreviewed · 1" }));
    await user.click(within(typeFilters).getByRole("button", { name: "Map · 1" }));
    expect(await expectCard("Chart of the missing road")).toBeInTheDocument();
    expect(screen.getByText("Showing 1 of 3 visual assets")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reset filters" }));
    await waitFor(() =>
      expect(screen.getAllByRole("listitem", { name: /^Visual asset:/ })).toHaveLength(3),
    );
    expect(search).toHaveValue("");
    expect(within(rightsFilters).getByRole("button", { name: "All rights · 3" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(map.id).toBeTruthy();
    search.blur();
    await user.keyboard("/");
    await waitFor(() => expect(search).toHaveFocus());
  });

  it("saves a standalone publication note only when changed without changing rights", async () => {
    const user = userEvent.setup();
    await mockInvoke("create_project", {
      input: { name: "Visual note project", parentDirectory: "~" },
    });
    const imported = (await mockInvoke("import_visual_asset", {
      input: {
        path: VISUAL_SAMPLE_IMAGES[1]!.dataUrl,
        title: "Note study",
        assetType: "character",
        description: "Character study for the note test.",
        altText: null,
        sourceUrl: null,
        creator: "Test Studio",
        attribution: null,
        license: null,
        restrictions: null,
        entityIds: [],
      },
    })) as { id: string };
    await mockInvoke("review_visual_asset_publication", {
      input: {
        assetId: imported.id,
        status: "approved",
        note: "Commissioned artwork; publication cleared for print and ebook.",
      },
    });
    renderVisuals();
    const card = await expectCard("Note study");
    await user.click(within(card).getByRole("button", { name: "View details" }));
    const detail = await screen.findByRole("dialog", { name: "Note study" });
    const note = within(detail).getByLabelText("Publication rights note (optional)");
    const saveNote = within(detail).getByRole("button", { name: "Save note" });
    expect(saveNote).toBeDisabled();
    expect(
      within(detail).getByText("Saves the note without changing the rights decision."),
    ).toBeInTheDocument();

    await user.type(note, " Renewal checked.");
    expect(saveNote).toBeEnabled();
    await user.click(saveNote);
    expect(await within(detail).findByRole("status")).toHaveTextContent("Publication note saved.");
    await waitFor(() => expect(saveNote).toBeDisabled());
    expect(within(detail).getAllByText("Rights: Cleared for publication").length).toBeGreaterThan(
      0,
    );
    expect(note).toHaveValue(
      "Commissioned artwork; publication cleared for print and ebook. Renewal checked.",
    );
  });

  it("shows a missing-file warning in the card and detail without breaking metadata", async () => {
    const user = userEvent.setup();
    const raw = localStorage.getItem("writer-copilot.mock.v1");
    expect(raw).not.toBeNull();
    const state = JSON.parse(raw!) as {
      currentId: string;
      projects: Array<{
        id: string;
        visualAssetContents: Record<string, unknown>;
      }>;
    };
    const project = state.projects.find((entry) => entry.id === state.currentId)!;
    delete project.visualAssetContents["10000000-0000-7000-8000-000000000103"];
    localStorage.setItem("writer-copilot.mock.v1", JSON.stringify(state));
    vi.resetModules();

    renderVisuals();
    const card = await expectCard("The house that moved");
    expect(within(card).getByText("Image file missing")).toBeInTheDocument();
    await user.click(within(card).getByRole("button", { name: "View details" }));
    const detail = await screen.findByRole("dialog", { name: "The house that moved" });
    expect(
      await within(detail).findByText(
        "The image file is missing from this project. Metadata is still available.",
      ),
    ).toBeInTheDocument();
    expect(within(detail).getAllByText("Canon: Candidate").length).toBeGreaterThan(0);
    expect(
      within(detail).getByText(
        "Dark house silhouetted on a sea hill with two paper-lit windows and a red roof.",
      ),
    ).toBeInTheDocument();
  });
});
