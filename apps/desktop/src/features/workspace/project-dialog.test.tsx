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

describe("ProjectDialog tabs", () => {
  it("links tabs to panels and moves with arrow, Home, and End keys", async () => {
    const user = userEvent.setup();
    const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
    renderDialog(workspace.project);

    const projectTab = screen.getByRole("tab", { name: "Project" });
    expect(projectTab).toHaveAttribute("aria-controls", "project-panel-project");
    expect(screen.getByRole("tabpanel", { name: "Project" })).toHaveAttribute(
      "id",
      "project-panel-project",
    );

    projectTab.focus();
    await user.keyboard("{ArrowRight}");
    const narrativeTab = screen.getByRole("tab", { name: "Narrative structure" });
    expect(narrativeTab).toHaveFocus();
    expect(narrativeTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel", { name: "Narrative structure" })).toHaveAttribute(
      "id",
      "project-panel-narrative",
    );

    await user.keyboard("{End}");
    expect(screen.getByRole("tab", { name: "Style profile" })).toHaveFocus();

    await user.keyboard("{Home}");
    expect(projectTab).toHaveFocus();
  });
});

describe("ProjectDialog style profile", () => {
  it("creates a profile, saves it, and shows it after reopen", async () => {
    const user = userEvent.setup();
    const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
    const first = renderDialog(workspace.project);

    await user.click(screen.getByRole("tab", { name: "Style profile" }));
    expect(await screen.findByText("No style profile yet")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Create style profile" }));

    await user.type(screen.getByLabelText("Audience"), "Adult");
    await user.type(screen.getByLabelText("Genres"), "Fantasy, Mystery");
    await user.selectOptions(screen.getByLabelText("Point of view"), "first");
    await user.selectOptions(screen.getByLabelText("Tense"), "present");
    await user.selectOptions(screen.getByLabelText("Narrative distance"), "intimate");
    await user.type(screen.getByLabelText("Voice notes"), "Dry and precise.");
    await user.type(screen.getByLabelText("Style preferences"), "Concrete verbs.");
    await user.type(screen.getByLabelText("Avoid list"), "Purple prose.");
    await user.type(screen.getByLabelText("Content boundaries"), "No on-page torture.");
    await user.click(screen.getByRole("button", { name: "Save profile" }));

    expect(await screen.findByText("Saved", { exact: true })).toBeInTheDocument();
    first.unmount();

    renderDialog(workspace.project);
    await user.click(screen.getByRole("tab", { name: "Style profile" }));
    expect(await screen.findByDisplayValue("Adult")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Fantasy, Mystery")).toBeInTheDocument();
    expect(screen.getByLabelText("Point of view")).toHaveValue("first");
    expect(screen.getByLabelText("Tense")).toHaveValue("present");
    expect(screen.getByLabelText("Narrative distance")).toHaveValue("intimate");
    expect(screen.getByDisplayValue("No on-page torture.")).toBeInTheDocument();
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
