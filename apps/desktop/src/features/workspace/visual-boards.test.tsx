import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { VisualBoardItem } from "@writer-copilot/contracts";
import { mockInvoke } from "@/lib/mock/mock-backend";
import { VisualsStudioView } from "@/features/workspace/visual-studio-view";
import { groupBoardItems, boardAssetExploratory } from "@/features/workspace/visual-boards-model";

function renderStudio() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <VisualsStudioView />
    </QueryClientProvider>,
  );
}

async function openBoards() {
  renderStudio();
  await screen.findByRole("heading", { name: "Visuals" });
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Boards" }));
  return user;
}

beforeEach(async () => {
  localStorage.clear();
  await mockInvoke("open_project", {
    path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
  });
});

describe("visual boards model", () => {
  const item = (overrides: Partial<VisualBoardItem>): VisualBoardItem => ({
    id: crypto.randomUUID(),
    itemType: "entity",
    targetId: "target",
    title: "Item",
    excerpt: "",
    archived: false,
    unavailable: false,
    asset: null,
    size: "standard",
    groupLabel: null,
    note: "",
    sortOrder: 0,
    ...overrides,
  });

  it("groups items by first position and detects exploratory assets", () => {
    const groups = groupBoardItems([
      item({ id: "b", targetId: "b", groupLabel: "Places", sortOrder: 1 }),
      item({ id: "a", targetId: "a", groupLabel: "People", sortOrder: 0 }),
      item({ id: "c", targetId: "c", groupLabel: "Places", sortOrder: 2 }),
    ]);
    expect(groups.map((group) => group.label)).toEqual(["People", "Places"]);
    expect(groups[1]?.items.map((entry) => entry.id)).toEqual(["b", "c"]);

    const exploratory = item({
      itemType: "visualAsset",
      asset: {
        assetType: "map",
        lifecycleStatus: "reference",
        publicationStatus: "unreviewed",
        fileAvailable: true,
        altText: null,
      },
    });
    expect(boardAssetExploratory("mood", exploratory)).toBe(true);
    expect(boardAssetExploratory("canon", exploratory)).toBe(false);
  });
});

describe("VisualsStudioView boards", () => {
  it("switches sections, shows seeded canon and mood boards with markers", async () => {
    const user = await openBoards();
    expect(screen.getByRole("heading", { name: "Visuals" })).toBeInTheDocument();
    await user.click(await screen.findByRole("button", { name: /^Saltmere visual canon/ }));
    expect(
      await screen.findByRole("heading", { name: "Saltmere visual canon" }),
    ).toBeInTheDocument();
    const canonItem = await screen.findByRole("listitem", {
      name: "Board item: Mara at the tideline",
    });
    expect(within(canonItem).getByText("Canon: Approved")).toBeInTheDocument();
    expect(within(canonItem).getByText("Rights: Cleared for publication")).toBeInTheDocument();
    expect(within(canonItem).getByText(/Note:/)).toBeInTheDocument();
    expect(
      within(canonItem).getByRole("button", {
        name: "Move Mara at the tideline earlier in People",
      }),
    ).toBeDisabled();

    await user.click(screen.getByRole("button", { name: /Saltmere mood board/ }));
    expect(await screen.findByRole("heading", { name: "Saltmere mood board" })).toBeInTheDocument();
    const chart = await screen.findByRole("listitem", {
      name: "Board item: Chart of the missing road",
    });
    expect(within(chart).getByText("Exploratory · Not canon approved")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Maps" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Library" }));
    expect(
      await screen.findByRole("listitem", { name: "Visual asset: Mara at the tideline" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Boards" }));
    expect(await screen.findByRole("heading", { name: "Saltmere mood board" })).toBeInTheDocument();
  });

  it("creates a canon board, restricts assets to approved, adds and edits an item", async () => {
    const user = await openBoards();
    await user.click(await screen.findByRole("button", { name: /^Saltmere visual canon/ }));
    await screen.findByRole("heading", { name: "Saltmere visual canon" });
    await user.click(screen.getByRole("button", { name: "New board" }));
    const dialog = await screen.findByRole("dialog", { name: "New board" });
    await waitFor(() => expect(within(dialog).getByLabelText("Title")).toHaveFocus());
    expect(within(dialog).getByText("Required")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Create board" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Enter a board title before saving.",
    );
    await user.type(within(dialog).getByLabelText("Title"), "Harbour faces");
    await user.type(
      within(dialog).getByLabelText("Description (optional)"),
      "Faces of the harbour.",
    );
    await user.keyboard("{Control>}{Enter}{/Control}");
    expect(await screen.findByRole("heading", { name: "Harbour faces" })).toBeInTheDocument();
    expect(screen.getByText("This board has no items yet.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add item" }));
    const itemDialog = await screen.findByRole("dialog", { name: "Add item to board" });
    expect(within(itemDialog).getByLabelText("Item type")).toHaveValue("visualAsset");
    expect(
      await within(itemDialog).findByRole("radio", { name: "Select Mara at the tideline" }),
    ).toBeEnabled();
    expect(
      within(itemDialog).queryByRole("radio", { name: "Select Chart of the missing road" }),
    ).not.toBeInTheDocument();
    expect(within(itemDialog).getByRole("button", { name: "Add to board" })).toBeDisabled();
    await user.click(
      within(itemDialog).getByRole("radio", { name: "Select Mara at the tideline" }),
    );
    await user.selectOptions(within(itemDialog).getByLabelText("Size"), "wide");
    await user.type(within(itemDialog).getByLabelText("Group label (optional)"), "People");
    await user.type(
      within(itemDialog).getByLabelText("Note (optional)"),
      "Defines Mara's silhouette.",
    );
    await user.click(within(itemDialog).getByRole("button", { name: "Add to board" }));
    await waitFor(() => expect(itemDialog).not.toBeInTheDocument());
    const card = await screen.findByRole("listitem", { name: "Board item: Mara at the tideline" });
    expect(screen.getAllByRole("heading", { name: "People" }).length).toBeGreaterThan(0);
    expect(within(card).getByText("Defines Mara's silhouette.")).toBeInTheDocument();

    await user.click(within(card).getByRole("button", { name: "Edit item: Mara at the tideline" }));
    const editDialog = await screen.findByRole("dialog", {
      name: "Edit item: Mara at the tideline",
    });
    await user.selectOptions(within(editDialog).getByLabelText("Size"), "standard");
    await user.clear(within(editDialog).getByLabelText("Note (optional)"));
    await user.type(within(editDialog).getByLabelText("Note (optional)"), "Approved lead face.");
    await user.click(within(editDialog).getByRole("button", { name: "Save item" }));
    await waitFor(() => expect(editDialog).not.toBeInTheDocument());
    expect(
      await within(
        await screen.findByRole("listitem", { name: "Board item: Mara at the tideline" }),
      ).findByText("Approved lead face."),
    ).toBeInTheDocument();
  });

  it("adds record items on mood boards, reorders within groups, removes, edits and deletes boards", async () => {
    const user = await openBoards();
    await user.click(await screen.findByRole("button", { name: /^Saltmere visual canon/ }));
    await screen.findByRole("heading", { name: "Saltmere visual canon" });
    await user.click(screen.getByRole("button", { name: "New board" }));
    const createDialog = await screen.findByRole("dialog", { name: "New board" });
    await user.type(within(createDialog).getByLabelText("Title"), "Mood test");
    await user.click(within(createDialog).getByLabelText(/Mood board/));
    await user.click(within(createDialog).getByRole("button", { name: "Create board" }));
    expect(await screen.findByRole("heading", { name: "Mood test" })).toBeInTheDocument();

    const addEntity = async (title: string) => {
      await user.click(screen.getByRole("button", { name: "Add item" }));
      const dialog = await screen.findByRole("dialog", { name: "Add item to board" });
      await user.selectOptions(within(dialog).getByLabelText("Item type"), "entity");
      const radio = await within(dialog).findByRole("radio", { name: `Select ${title}` });
      await user.click(radio);
      await user.type(within(dialog).getByLabelText("Group label (optional)"), "Places");
      await user.click(within(dialog).getByRole("button", { name: "Add to board" }));
      await waitFor(() => expect(dialog).not.toBeInTheDocument());
    };
    await addEntity("Ivo Marrow");
    await addEntity("Saltmere");
    const ivo = await screen.findByRole("listitem", { name: "Board item: Ivo Marrow" });
    expect(
      within(ivo).getByRole("button", { name: "Move Ivo Marrow earlier in Places" }),
    ).toBeDisabled();
    await user.click(within(ivo).getByRole("button", { name: "Move Ivo Marrow later in Places" }));
    await waitFor(() =>
      expect(screen.getByRole("status").textContent).toContain("Ivo Marrow moved later in Places."),
    );
    await waitFor(() => {
      const cards = within(screen.getByRole("region", { name: "Places items" })).getAllByRole(
        "listitem",
      );
      expect(cards[0]).toHaveAccessibleName("Board item: Saltmere");
      expect(cards[1]).toHaveAccessibleName("Board item: Ivo Marrow");
    });
    const cards = within(screen.getByRole("region", { name: "Places items" })).getAllByRole(
      "listitem",
    );
    await waitFor(() =>
      expect(
        within(cards[1]!).getByRole("button", { name: "Move Ivo Marrow earlier in Places" }),
      ).toHaveFocus(),
    );

    await user.click(
      within(cards[1]!).getByRole("button", { name: "Remove Ivo Marrow from board" }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("listitem", { name: "Board item: Ivo Marrow" }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("status").textContent).toContain("Ivo Marrow removed from the board.");

    await user.click(screen.getByRole("button", { name: "Edit board" }));
    const editBoard = await screen.findByRole("dialog", { name: "Edit board" });
    await waitFor(() => expect(within(editBoard).getByLabelText("Title")).toHaveFocus());
    await user.clear(within(editBoard).getByLabelText("Title"));
    await user.type(within(editBoard).getByLabelText("Title"), "Renamed mood");
    await user.click(within(editBoard).getByRole("button", { name: "Save board" }));
    expect(await screen.findByRole("heading", { name: "Renamed mood" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Delete board" }));
    const confirm = await screen.findByRole("dialog", { name: "Delete “Renamed mood”?" });
    await user.click(within(confirm).getByRole("button", { name: "Delete board" }));
    await waitFor(() =>
      expect(screen.queryByRole("heading", { name: "Renamed mood" })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("heading", { level: 3 })).toBeInTheDocument();
    const assets = (await mockInvoke("list_visual_assets")) as unknown[];
    expect(assets.length).toBe(3);
  });

  it("marks exploratory mood assets in the picker", async () => {
    const user = await openBoards();
    await screen.findByRole("button", { name: "New board" });
    await user.click(screen.getByRole("button", { name: /^Saltmere mood board/ }));
    await screen.findByRole("heading", { name: "Saltmere mood board" });
    await user.click(screen.getByRole("button", { name: "Add item" }));
    const dialog = await screen.findByRole("dialog", { name: "Add item to board" });
    const chart = await within(dialog).findByRole("radio", {
      name: "Select Chart of the missing road",
    });
    expect(chart).toBeDisabled();
    expect(within(dialog).getAllByText("Exploratory · Not canon approved").length).toBeGreaterThan(
      0,
    );
  });

  it("shows the empty state for a project without boards", async () => {
    await mockInvoke("create_project", {
      input: { name: "Empty boards project", parentDirectory: "~" },
    });
    const user = userEvent.setup();
    renderStudio();
    await screen.findByRole("heading", { name: "Visuals" });
    await user.click(screen.getByRole("button", { name: "Boards" }));
    expect(await screen.findByText("No boards yet.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create your first board" })).toBeInTheDocument();
  });
});
