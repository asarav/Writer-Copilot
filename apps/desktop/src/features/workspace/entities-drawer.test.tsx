import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { DocumentSummary } from "@writer-copilot/contracts";
import { mockInvoke } from "@/lib/mock/mock-backend";
import { EntitiesDrawer } from "@/features/workspace/entities-drawer";

function renderDrawer(documents: DocumentSummary[]) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <EntitiesDrawer
        open
        onOpenChange={() => undefined}
        documents={documents}
        onOpenSource={() => undefined}
      />
    </QueryClientProvider>,
  );
}

beforeEach(async () => {
  localStorage.clear();
  await mockInvoke("open_project", {
    path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
  });
});

describe("EntitiesDrawer", () => {
  it("shows the empty state, creates an entity, and adds an alias", async () => {
    const user = userEvent.setup();
    await mockInvoke("create_project", {
      input: { name: "Empty entity project", parentDirectory: "~" },
    });
    const workspace = (await mockInvoke("get_workspace")) as {
      documents: DocumentSummary[];
    };
    renderDrawer(workspace.documents);

    expect(await screen.findByText(/No entities yet/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "New entity" }));

    const dialog = screen.getByRole("dialog", { name: /Name a new entity/i });
    await user.type(within(dialog).getByLabelText("Name"), "Mara");
    await user.click(within(dialog).getByRole("button", { name: "Add entity" }));

    expect(await screen.findByRole("heading", { name: "Mara" })).toBeInTheDocument();
    expect(screen.queryByText(/Also used by/i)).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Add alias"), "The Cartographer's Daughter");
    await user.click(screen.getByRole("button", { name: "Add" }));

    expect(await screen.findByText("The Cartographer's Daughter")).toBeInTheDocument();
  });

  it("keeps fact submit disabled until the object is valid", async () => {
    const user = userEvent.setup();
    const workspace = (await mockInvoke("get_workspace")) as {
      documents: DocumentSummary[];
    };
    renderDrawer(workspace.documents);

    await user.click(await screen.findByRole("button", { name: "New entity" }));
    const entityDialog = screen.getByRole("dialog", { name: /Name a new entity/i });
    await user.type(within(entityDialog).getByLabelText("Name"), "Mara");
    await user.click(within(entityDialog).getByRole("button", { name: "Add entity" }));

    await user.click(await screen.findByRole("button", { name: "Add fact" }));
    const factDialog = screen.getByRole("dialog", { name: "Add a fact." });
    const addFactButton = within(factDialog).getByRole("button", { name: "Add fact" });
    await user.type(within(factDialog).getByLabelText("Predicate"), "carries");

    expect(addFactButton).toBeDisabled();

    await user.selectOptions(within(factDialog).getByLabelText("Object type"), "number");
    await user.type(within(factDialog).getByLabelText("Object value"), "not-a-number");
    expect(addFactButton).toBeDisabled();

    await user.clear(within(factDialog).getByLabelText("Object value"));
    await user.type(within(factDialog).getByLabelText("Object value"), "42");
    expect(addFactButton).toBeEnabled();

    await user.selectOptions(within(factDialog).getByLabelText("Object type"), "boolean");
    await user.clear(within(factDialog).getByLabelText("Object value"));
    await user.type(within(factDialog).getByLabelText("Object value"), "yes");
    expect(addFactButton).toBeDisabled();

    await user.clear(within(factDialog).getByLabelText("Object value"));
    await user.type(within(factDialog).getByLabelText("Object value"), "true");
    expect(addFactButton).toBeEnabled();

    await user.selectOptions(within(factDialog).getByLabelText("Object type"), "entity");
    expect(addFactButton).toBeDisabled();
  });

  it("creates a relationship between same-name entities and locks superseded history", async () => {
    const user = userEvent.setup();
    const workspace = (await mockInvoke("get_workspace")) as {
      documents: DocumentSummary[];
    };
    renderDrawer(workspace.documents);

    for (const description of ["Returns home.", "A different Mara."]) {
      await user.click(await screen.findByRole("button", { name: "New entity" }));
      const entityDialog = screen.getByRole("dialog", { name: /Name a new entity/i });
      await user.type(within(entityDialog).getByLabelText("Name"), "Mara");
      await user.type(within(entityDialog).getByLabelText("Description"), description);
      await user.click(within(entityDialog).getByRole("button", { name: "Add entity" }));
      await screen.findByRole("heading", { name: "Mara" });
    }

    const list = screen.getByRole("complementary", { name: "Entity list" });
    const entries = within(list).getAllByRole("button", { name: /^Mara/ });
    if (!entries[0]) throw new Error("The entity list should contain both Maras.");
    await user.click(entries[0]);

    await user.click(await screen.findByRole("button", { name: "Add relationship" }));
    const dialog = screen.getByRole("dialog", { name: "Add a relationship." });
    await user.selectOptions(
      within(dialog).getByLabelText("Other entity"),
      within(dialog).getByRole("option", { name: /A different Mara/ }),
    );
    await user.type(within(dialog).getByLabelText("Kind"), "rival");
    await user.type(within(dialog).getByLabelText("Label"), "rival of");
    await user.click(within(dialog).getByRole("button", { name: "Add relationship" }));

    expect(await screen.findByText("rival of", { exact: true })).toBeInTheDocument();
    const card = screen.getByText("rival of", { exact: true }).closest("li");
    if (!card) throw new Error("The relationship card should exist.");
    await user.click(within(card).getByRole("button", { name: "Attach" }));
    const evidenceDialog = screen.getByRole("dialog", { name: "Attach evidence." });
    await user.click(within(evidenceDialog).getByRole("button", { name: "Attach evidence" }));
    expect(await within(card).findByText(/Evidence · 1/)).toBeInTheDocument();

    await user.click(within(card).getByRole("button", { name: "Supersede" }));
    const confirmation = screen.getByRole("dialog", { name: "Supersede this relationship?" });
    await user.click(within(confirmation).getByRole("button", { name: "Supersede relationship" }));

    expect(await within(card).findByText("Superseded", { exact: true })).toBeInTheDocument();
    expect(within(card).getByRole("button", { name: "Edit" })).toBeDisabled();
    expect(within(card).getByRole("button", { name: "Confirm" })).toBeDisabled();
    expect(within(card).getByRole("button", { name: "Supersede" })).toBeDisabled();
  });

  it("creates a location hierarchy through the world profile dialog", async () => {
    const user = userEvent.setup();
    const workspace = (await mockInvoke("get_workspace")) as {
      documents: DocumentSummary[];
    };
    renderDrawer(workspace.documents);

    for (const name of ["The coast", "The harbour"]) {
      await user.click(await screen.findByRole("button", { name: "New entity" }));
      const entityDialog = screen.getByRole("dialog", { name: /Name a new entity/i });
      await user.type(within(entityDialog).getByLabelText("Name"), name);
      await user.selectOptions(within(entityDialog).getByLabelText("Kind"), "location");
      await user.click(within(entityDialog).getByRole("button", { name: "Add entity" }));
      await screen.findByRole("heading", { name });
    }

    await user.click(await screen.findByRole("button", { name: "Create profile" }));
    const profileDialog = screen.getByRole("dialog", { name: "Write a world profile." });
    await user.selectOptions(
      within(profileDialog).getByLabelText("Parent location"),
      within(profileDialog).getByRole("option", { name: "The coast" }),
    );
    await user.type(within(profileDialog).getByLabelText("Summary"), "A working harbour.");
    await user.type(within(profileDialog).getByLabelText("Details"), "It floods in winter.");
    await user.click(within(profileDialog).getByRole("button", { name: "Create profile" }));

    expect(await screen.findByText(/within The coast/)).toBeInTheDocument();
    expect(await screen.findByText("It floods in winter.")).toBeInTheDocument();
    expect(screen.getByText("Unreviewed", { exact: true })).toBeInTheDocument();
  });

  it("creates an organization profile with a seat location", async () => {
    const user = userEvent.setup();
    const workspace = (await mockInvoke("get_workspace")) as {
      documents: DocumentSummary[];
    };
    renderDrawer(workspace.documents);

    await user.click(await screen.findByRole("button", { name: "New entity" }));
    let entityDialog = screen.getByRole("dialog", { name: /Name a new entity/i });
    await user.type(within(entityDialog).getByLabelText("Name"), "The harbour");
    await user.selectOptions(within(entityDialog).getByLabelText("Kind"), "location");
    await user.click(within(entityDialog).getByRole("button", { name: "Add entity" }));
    await screen.findByRole("heading", { name: "The harbour" });

    await user.click(screen.getByRole("button", { name: "New entity" }));
    entityDialog = screen.getByRole("dialog", { name: /Name a new entity/i });
    await user.type(within(entityDialog).getByLabelText("Name"), "The guild");
    await user.selectOptions(within(entityDialog).getByLabelText("Kind"), "organization");
    await user.click(within(entityDialog).getByRole("button", { name: "Add entity" }));
    await screen.findByRole("heading", { name: "The guild" });

    await user.click(await screen.findByRole("button", { name: "Create profile" }));
    const profileDialog = screen.getByRole("dialog", { name: "Write a world profile." });
    await user.selectOptions(
      within(profileDialog).getByLabelText("Seat"),
      within(profileDialog).getAllByRole("option", { name: "The harbour" })[0],
    );
    await user.type(
      within(profileDialog).getByLabelText("Summary"),
      "The guild keeps the coast road.",
    );
    await user.type(within(profileDialog).getByLabelText("Founded label"), "Year 12");
    await user.click(within(profileDialog).getByRole("button", { name: "Create profile" }));

    expect(await screen.findByText(/seat The harbour/)).toBeInTheDocument();
    expect(await screen.findByText(/Founded Year 12/)).toBeInTheDocument();
    expect(screen.getByText("Organization record", { exact: false })).toBeInTheDocument();
  });

  it("supersedes a fact and locks it as history", async () => {
    const user = userEvent.setup();
    const workspace = (await mockInvoke("get_workspace")) as {
      documents: DocumentSummary[];
    };
    renderDrawer(workspace.documents);

    await user.click(await screen.findByRole("button", { name: "New entity" }));
    const entityDialog = screen.getByRole("dialog", { name: /Name a new entity/i });
    await user.type(within(entityDialog).getByLabelText("Name"), "Mara");
    await user.click(within(entityDialog).getByRole("button", { name: "Add entity" }));

    await user.click(await screen.findByRole("button", { name: "Add fact" }));
    const factDialog = screen.getByRole("dialog", { name: "Add a fact." });
    await user.type(within(factDialog).getByLabelText("Predicate"), "carries");
    await user.type(within(factDialog).getByLabelText("Object value"), "a knife");
    await user.click(within(factDialog).getByRole("button", { name: "Add fact" }));

    expect(await screen.findByText("Unreviewed")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Supersede" }));

    const confirmation = screen.getByRole("dialog", { name: "Supersede this fact?" });
    await user.click(within(confirmation).getByRole("button", { name: "Supersede fact" }));

    expect(await screen.findByText("Superseded", { exact: true })).toBeInTheDocument();
    const factCard = screen.getByText("carries").closest("li");
    if (!factCard) throw new Error("The fact card should exist.");
    expect(within(factCard).getByRole("button", { name: "Edit" })).toBeDisabled();
    expect(within(factCard).getByRole("button", { name: "Confirm" })).toBeDisabled();
    expect(within(factCard).getByRole("button", { name: "Supersede" })).toBeDisabled();
  });

  it("writes a character profile, adds a state, attaches evidence, and archives the state", async () => {
    const user = userEvent.setup();
    const workspace = (await mockInvoke("get_workspace")) as {
      documents: DocumentSummary[];
    };
    renderDrawer(workspace.documents);

    await user.click(await screen.findByRole("button", { name: "New entity" }));
    const entityDialog = screen.getByRole("dialog", { name: /Name a new entity/i });
    await user.type(within(entityDialog).getByLabelText("Name"), "Mara");
    await user.click(within(entityDialog).getByRole("button", { name: "Add entity" }));

    await screen.findByRole("heading", { name: "Mara" });
    expect(screen.getByRole("heading", { name: "Character profile" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Write profile" }));
    const profileDialog = screen.getByRole("dialog", { name: "Write a character profile." });
    await user.type(within(profileDialog).getByLabelText("Summary"), "A watchful cartographer.");
    await user.type(within(profileDialog).getByLabelText("Temperament"), "Quiet under pressure.");
    await user.type(
      within(profileDialog).getByLabelText("Speech profile"),
      "Short, exact sentences.",
    );
    await user.click(within(profileDialog).getByRole("button", { name: "Create profile" }));

    expect(await screen.findByText("A watchful cartographer.")).toBeInTheDocument();
    expect(await screen.findByText("Quiet under pressure.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit profile" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add state" }));
    const stateDialog = screen.getByRole("dialog", { name: "Add a character state." });
    await user.type(within(stateDialog).getByLabelText("Label"), "Grieving");
    await user.type(within(stateDialog).getByLabelText("Details"), "Keeps to the stern.");
    const addState = within(stateDialog).getByRole("button", { name: "Add state" });
    await waitFor(() => expect(addState).toBeEnabled());
    await user.click(addState);

    expect(await screen.findByRole("heading", { name: "Grieving" })).toBeInTheDocument();
    expect(screen.getByText("Keeps to the stern.")).toBeInTheDocument();
    expect(screen.getByText("Emotional", { exact: true })).toBeInTheDocument();

    const statesSection = screen
      .getByRole("heading", { name: "States over time" })
      .closest("section");
    if (!statesSection) throw new Error("The states section should exist.");
    const stateCard = within(statesSection)
      .getByRole("heading", { name: "Grieving" })
      .closest("li");
    if (!stateCard) throw new Error("The state card should exist.");
    await user.click(within(stateCard).getByRole("button", { name: "Attach" }));
    const evidenceDialog = screen.getByRole("dialog", { name: /Attach evidence/i });
    await user.click(within(evidenceDialog).getByRole("button", { name: "Attach evidence" }));
    expect(await within(stateCard).findByText(/revision 1/)).toBeInTheDocument();

    await user.click(within(stateCard).getByRole("button", { name: "Archive" }));
    const archiveDialog = screen.getByRole("dialog", { name: "Archive this character state?" });
    await user.click(within(archiveDialog).getByRole("button", { name: "Archive state" }));

    expect(await screen.findByText(/No temporary states yet/)).toBeInTheDocument();
  });
});
