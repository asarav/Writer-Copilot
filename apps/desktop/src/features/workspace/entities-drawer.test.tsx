import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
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
});
