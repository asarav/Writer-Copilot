import { useState } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type {
  LocalAssistantSettings,
  ProjectLocalAssistantPermission,
  WorkspaceSnapshot,
} from "@writer-copilot/contracts";
import { mockInvoke } from "@/lib/mock/mock-backend";
import { LocalAssistantSettingsDialog } from "@/features/workspace/local-assistant-settings-dialog";

const DEMO_PATH = "~/Documents/Writer Copilot/The Cartographer's Daughter";

function renderDialog(projectId: string, projectName: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  function Harness() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Open local assistant settings
        </button>
        <LocalAssistantSettingsDialog
          open={open}
          onOpenChange={setOpen}
          projectId={projectId}
          projectName={projectName}
        />
      </>
    );
  }
  return render(
    <QueryClientProvider client={queryClient}>
      <Harness />
    </QueryClientProvider>,
  );
}

beforeEach(async () => {
  localStorage.clear();
  await mockInvoke("open_project", { path: DEMO_PATH });
});

describe("LocalAssistantSettingsDialog", () => {
  it("shows off defaults, validates inline, and saves with Ctrl+Enter", async () => {
    const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
    const user = userEvent.setup();
    renderDialog(workspace.project.id, workspace.project.name);
    await user.click(screen.getByRole("button", { name: "Open local assistant settings" }));
    const dialog = await screen.findByRole("dialog", { name: "Local assistant" });
    expect(screen.getByText("Local assistant is off.")).toBeInTheDocument();
    const enabled = screen.getByRole("checkbox", { name: /Turn on the local assistant/ });
    expect(enabled).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: /Allow in this project/ })).not.toBeChecked();
    expect(screen.getByLabelText("Context limit (tokens)")).toHaveValue(8000);
    expect(screen.getByLabelText("Timeout (seconds)")).toHaveValue(30);
    expect(screen.getByLabelText("Maximum output (tokens)")).toHaveValue(600);

    await user.click(enabled);
    await user.type(
      screen.getByLabelText("Local endpoint"),
      "https://example.com/v1/chat/completions",
    );
    await user.type(screen.getByLabelText("Model name"), "qwen2.5:7b");
    await user.click(screen.getByRole("button", { name: "Save settings" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/plain http:\/\//);
    expect(dialog).toBeVisible();
    expect(screen.getByLabelText("Local endpoint")).toHaveAttribute("aria-invalid", "true");

    await user.clear(screen.getByLabelText("Local endpoint"));
    await user.type(
      screen.getByLabelText("Local endpoint"),
      "http://localhost:11434/v1/chat/completions",
    );
    await user.click(screen.getByRole("checkbox", { name: /Allow in this project/ }));
    await user.click(screen.getByLabelText("Context limit (tokens)"));
    await user.keyboard("{Control>}{Enter}{/Control}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Local assistant" })).not.toBeInTheDocument();
    });
    const settings = (await mockInvoke("get_local_assistant_settings")) as LocalAssistantSettings;
    expect(settings.enabled).toBe(true);
    expect(settings.endpoint).toBe("http://localhost:11434/v1/chat/completions");
    expect(settings.model).toBe("qwen2.5:7b");
    const permission = (await mockInvoke(
      "get_project_local_assistant_permission",
    )) as ProjectLocalAssistantPermission;
    expect(permission.allowed).toBe(true);
  });

  it("shows number bound errors and closes on Escape with focus returned", async () => {
    const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
    const user = userEvent.setup();
    renderDialog(workspace.project.id, workspace.project.name);
    const opener = screen.getByRole("button", { name: "Open local assistant settings" });
    await user.click(opener);
    await screen.findByRole("dialog", { name: "Local assistant" });
    const contextLimit = screen.getByLabelText("Context limit (tokens)");
    await user.clear(contextLimit);
    await user.type(contextLimit, "100");
    await user.click(screen.getByRole("button", { name: "Save settings" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Context limit must be between 1000 and 32000 tokens.",
    );

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Local assistant" })).not.toBeInTheDocument();
    });
    await waitFor(() => expect(opener).toHaveFocus());
  });
});
