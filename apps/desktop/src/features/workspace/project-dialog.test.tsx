import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ProjectSummary, WorkspaceSnapshot } from "@writer-copilot/contracts";
import { mockInvoke } from "@/lib/mock/mock-backend";
import { ProjectDialog } from "@/features/workspace/project-dialog";

function renderDialog(project: ProjectSummary) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ProjectDialog
        open
        onOpenChange={() => undefined}
        project={project}
        onCloseProject={() => undefined}
        closing={false}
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

describe("ProjectDialog narrative structure", () => {
  it("creates a nested frame, changes the default, and archives a frame", async () => {
    const user = userEvent.setup();
    const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
    renderDialog(workspace.project);

    await user.click(screen.getByRole("tab", { name: "Narrative structure" }));
    expect(await screen.findByText("Outer frame")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add root frame" }));
    let dialog = screen.getByRole("dialog", { name: "Add a frame." });
    await user.type(within(dialog).getByLabelText("Label"), "Mirror world");
    await user.click(within(dialog).getByRole("button", { name: "Add frame" }));
    expect(await screen.findByText("Mirror world")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add child frame to Mirror world" }));
    dialog = screen.getByRole("dialog", { name: "Add a frame." });
    await user.type(within(dialog).getByLabelText("Label"), "Other side");
    await user.selectOptions(within(dialog).getByLabelText("Kind"), "character");
    await user.click(within(dialog).getByRole("button", { name: "Add frame" }));
    expect(await screen.findByText("Other side")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Set Mirror world as default" }));
    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: "Set Mirror world as default" }),
      ).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Archive Other side" }));
    const confirmation = screen.getByRole("dialog", { name: "Archive this frame?" });
    await user.click(within(confirmation).getByRole("button", { name: "Archive" }));
    await waitFor(() => {
      expect(screen.queryByText("Other side")).not.toBeInTheDocument();
    });
  });

  it("creates a story timeline and a branch", async () => {
    const user = userEvent.setup();
    const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
    renderDialog(workspace.project);

    await user.click(screen.getByRole("tab", { name: "Narrative structure" }));
    await screen.findByText("No timelines yet. Add a story timeline to begin.");

    await user.click(screen.getByRole("button", { name: "Add story timeline" }));
    let dialog = screen.getByRole("dialog", { name: "Add a timeline." });
    await user.type(within(dialog).getByLabelText("Label"), "Main line");
    await user.click(within(dialog).getByRole("button", { name: "Add timeline" }));
    expect(await screen.findByText("Main line")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add branch under Main line" }));
    dialog = screen.getByRole("dialog", { name: "Add a timeline." });
    await user.type(within(dialog).getByLabelText("Label"), "What if");
    await user.click(within(dialog).getByRole("button", { name: "Add timeline" }));
    expect(await screen.findByText("What if")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add branch under What if" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Archive What if" }));
    const confirmation = screen.getByRole("dialog", { name: "Archive this timeline?" });
    await user.click(within(confirmation).getByRole("button", { name: "Archive" }));
    await waitFor(() => {
      expect(screen.queryByText("What if")).not.toBeInTheDocument();
    });
  });
});
