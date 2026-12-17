import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type {
  ContextPackage,
  ContextPackageInput,
  LocalAssistantRunList,
  LocalAssistantSettings,
  LocalAssistantSuggestionList,
  WorkspaceSnapshot,
} from "@writer-copilot/contracts";
import { mockInvoke } from "@/lib/mock/mock-backend";
import { LocalDraftPanel } from "@/features/workspace/local-draft-panel";

const DEMO_PATH = "~/Documents/Writer Copilot/The Cartographer's Daughter";

function baseInput(documentIds: string[]): ContextPackageInput {
  return {
    documentIds,
    selection: null,
    frameId: null,
    timelineId: null,
    revealLimit: null,
    includeStyleProfile: false,
    includeBriefMetrics: false,
    includeEntities: false,
    includeFacts: false,
    includeRelationships: false,
    includeScenes: false,
    includeEvents: false,
    includeCharacterStates: false,
    includeKnowledgeBoundaries: false,
    includeContinuity: false,
    includeMeaningRecords: false,
    includeSignals: false,
  };
}

async function setup() {
  const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
  const input = baseInput([workspace.documents[0]!.id]);
  const contextPackage = (await mockInvoke("get_context_package", {
    input,
  })) as ContextPackage;
  return { workspace, input, contextPackage };
}

async function renderPanel() {
  const { workspace, input, contextPackage } = await setup();
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <LocalDraftPanel
        projectId={workspace.project.id}
        packageInput={input}
        contextPackage={contextPackage}
      />
    </QueryClientProvider>,
  );
  return { ...view, workspace, contextPackage };
}

async function enable(projectId: string) {
  await mockInvoke("save_local_assistant_settings", {
    settings: {
      enabled: true,
      endpoint: "http://127.0.0.1:11434/v1/chat/completions",
      model: "qwen2.5:7b",
      contextLimitTokens: 8000,
      timeoutSeconds: 30,
      maxOutputTokens: 600,
    },
  });
  await mockInvoke("set_project_local_assistant_permission", { allowed: true });
  return projectId;
}

beforeEach(async () => {
  localStorage.clear();
  localStorage.setItem("writer-copilot.mock-stream-delay-ms", "0");
  await mockInvoke("open_project", { path: DEMO_PATH });
});

describe("LocalDraftPanel", () => {
  it("is off and unexplaining until enabled and allowed, and makes no automatic call", async () => {
    const user = userEvent.setup();
    await renderPanel();
    expect(await screen.findByText("Local assistant is off.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Run local draft" })).not.toBeInTheDocument();
    const runsBefore = (await mockInvoke("list_local_assistant_runs")) as LocalAssistantRunList;

    await user.click(screen.getByRole("button", { name: "Open local assistant settings" }));
    expect(await screen.findByRole("dialog", { name: "Local assistant" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Local assistant" })).not.toBeInTheDocument();
    });
    const runsAfter = (await mockInvoke("list_local_assistant_runs")) as LocalAssistantRunList;
    expect(runsAfter.runs).toHaveLength(runsBefore.runs.length);
  });

  it("shows denied explanation when globally on but project denied", async () => {
    await mockInvoke("save_local_assistant_settings", {
      settings: {
        enabled: true,
        endpoint: "http://127.0.0.1:11434/v1/chat/completions",
        model: "qwen2.5:7b",
        contextLimitTokens: 8000,
        timeoutSeconds: 30,
        maxOutputTokens: 600,
      },
    });
    await renderPanel();
    expect(
      await screen.findByText("Local assistant is not allowed in this project."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Run local draft" })).not.toBeInTheDocument();
  });

  it("streams, copies, dismisses, and lists recent provenance without apply actions", async () => {
    const { workspace, contextPackage } = await setup();
    await enable(workspace.project.id);
    const user = userEvent.setup();
    const scrollIntoView = vi.fn();
    Object.defineProperty(Element.prototype, "scrollIntoView", {
      configurable: true,
      value: scrollIntoView,
    });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    await renderPanel();

    expect(await screen.findByText(contextPackage.digest)).toBeInTheDocument();
    expect(
      screen.getByText(/qwen2\.5:7b · 30s timeout · 600 max output tokens/),
    ).toBeInTheDocument();
    const template = screen.getByLabelText("Draft template");
    expect(template).toHaveValue("summarize_scope");
    expect(document.getElementById("local-draft-template-description")).toHaveTextContent(
      "Summarize what the selected chapters and records contain without judging quality.",
    );
    expect(within(template).getAllByRole("option")).toHaveLength(7);
    expect(
      within(template).getByRole("option", { name: "Check prose and style" }),
    ).toBeInTheDocument();
    expect(
      within(template).getByRole("option", { name: "Explore creative angles" }),
    ).toBeInTheDocument();
    expect(
      within(template).getByRole("option", { name: "Suggest story directions" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Creative templates offer exploratory interpretations/),
    ).toBeInTheDocument();
    expect(screen.getByText(/What this template asks/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /apply|insert/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Run local draft" }));
    expect(await screen.findByRole("heading", { name: "Untrusted draft" })).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("region", { name: "Local draft text" })).toHaveTextContent(
        "NOTE: Summarize scope",
      ),
    );
    await screen.findByRole("button", { name: "Dismiss" });
    await waitFor(() =>
      expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest", behavior: "auto" }),
    );
    expect(screen.queryByRole("button", { name: /apply|insert/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Copy" }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("NOTE: Summarize scope"));
    expect(await screen.findByText(/Draft copied to the clipboard/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Dismiss" }));
    await waitFor(() => {
      expect(screen.queryByRole("heading", { name: "Untrusted draft" })).not.toBeInTheDocument();
    });
    expect(await screen.findByText("Dismissed")).toBeInTheDocument();
    const suggestions = (await mockInvoke(
      "list_local_assistant_suggestions",
    )) as LocalAssistantSuggestionList;
    expect(suggestions.suggestions[0]?.status).toBe("dismissed");
  });

  it("cancels a running draft and keeps cancelled provenance", async () => {
    localStorage.setItem("writer-copilot.mock-stream-delay-ms", "1000");
    const { workspace } = await setup();
    await enable(workspace.project.id);
    const user = userEvent.setup();
    await renderPanel();
    await user.click(await screen.findByRole("button", { name: "Run local draft" }));
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(await screen.findByText(/Draft cancelled\. No text was kept\./)).toBeInTheDocument();
    expect(await screen.findByText("Cancelled")).toBeInTheDocument();
    const runs = (await mockInvoke("list_local_assistant_runs")) as LocalAssistantRunList;
    const cancelledRun = runs.runs.find((run) => run.status === "cancelled");
    expect(cancelledRun).toBeDefined();
    const suggestions = (await mockInvoke(
      "list_local_assistant_suggestions",
    )) as LocalAssistantSuggestionList;
    expect(suggestions.suggestions.some((entry) => entry.runId === cancelledRun?.id)).toBe(false);
  });

  it("shows endpoint errors with retry and recovers on retry", async () => {
    const { workspace } = await setup();
    await enable(workspace.project.id);
    localStorage.setItem("writer-copilot.mock-local-assistant-fail", "1");
    const user = userEvent.setup();
    await renderPanel();
    await user.click(await screen.findByRole("button", { name: "Run local draft" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Could not reach the local endpoint");
    await user.click(within(alert).getByRole("button", { name: "Retry" }));
    await waitFor(() =>
      expect(screen.getByRole("region", { name: "Local draft text" })).toHaveTextContent(
        "NOTE: Summarize scope",
      ),
    );
    await screen.findByRole("button", { name: "Dismiss" });
    const runs = (await mockInvoke("list_local_assistant_runs")) as LocalAssistantRunList;
    expect(runs.runs.some((run) => run.status === "failed")).toBe(true);
    expect(runs.runs.some((run) => run.status === "completed")).toBe(true);
  });

  it("rejects a changed scope digest and allows retry after refresh", async () => {
    const { workspace } = await setup();
    await enable(workspace.project.id);
    localStorage.setItem("writer-copilot.mock-local-assistant-digest-change", "1");
    const user = userEvent.setup();
    await renderPanel();
    await user.click(await screen.findByRole("button", { name: "Run local draft" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/context scope changed after the preview/);
    await user.click(within(alert).getByRole("button", { name: "Retry" }));
    await waitFor(() =>
      expect(screen.getByRole("region", { name: "Local draft text" })).toHaveTextContent(
        "NOTE: Summarize scope",
      ),
    );
    const settings = (await mockInvoke("get_local_assistant_settings")) as LocalAssistantSettings;
    expect(settings.enabled).toBe(true);
  });
});
