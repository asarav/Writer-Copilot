import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { DocumentSummary } from "@writer-copilot/contracts";
import { mockInvoke } from "@/lib/mock/mock-backend";
import { ScenesAndEventsDrawer } from "@/features/workspace/scenes-and-events-drawer";

function renderDrawer(documents: DocumentSummary[]) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ScenesAndEventsDrawer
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

describe("ScenesAndEventsDrawer", () => {
  it("creates a scene, adds an event with links, and locks a superseded scene", async () => {
    const user = userEvent.setup();
    await mockInvoke("create_entity", {
      input: { name: "Mara", kind: "character", description: null },
    });
    await mockInvoke("create_entity", {
      input: { name: "The harbour", kind: "location", description: null },
    });
    const workspace = (await mockInvoke("get_workspace")) as {
      documents: DocumentSummary[];
    };
    renderDrawer(workspace.documents);

    await user.click(await screen.findByRole("button", { name: "New scene" }));
    const sceneDialog = screen.getByRole("dialog", { name: "Mark a new scene." });
    await user.type(within(sceneDialog).getByLabelText("Title"), "The harbour at dusk");
    await user.selectOptions(within(sceneDialog).getByLabelText("Location"), "The harbour");
    await user.click(within(sceneDialog).getByRole("button", { name: "Add scene" }));

    expect(await screen.findByRole("heading", { name: "The harbour at dusk" })).toBeInTheDocument();
    expect(screen.queryByText(/Stale source anchor/)).not.toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Events" }));
    await user.click(await screen.findByRole("button", { name: "New event" }));
    const eventDialog = screen.getByRole("dialog", { name: "Enter a new event." });
    await user.type(within(eventDialog).getByLabelText("Title"), "The lamp is lit");
    await user.click(within(eventDialog).getByRole("checkbox", { name: "The harbour at dusk" }));
    await user.click(within(eventDialog).getByRole("checkbox", { name: "Mara" }));
    await user.click(within(eventDialog).getByRole("button", { name: "Add event" }));

    expect(await screen.findByRole("heading", { name: "The lamp is lit" })).toBeInTheDocument();
    expect(screen.getByText("Mara")).toBeInTheDocument();
    expect(screen.getByText("The harbour at dusk")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Scenes" }));
    const list = screen.getByRole("complementary", { name: "Scene list" });
    await user.click(within(list).getByRole("button", { name: /The harbour at dusk/ }));
    await user.click(await screen.findByRole("button", { name: "Supersede" }));
    const confirmation = screen.getByRole("dialog", { name: "Supersede this scene?" });
    await user.click(within(confirmation).getByRole("button", { name: "Supersede" }));

    expect(await screen.findByText("Superseded scenes are read-only.")).toBeInTheDocument();
  });
});
