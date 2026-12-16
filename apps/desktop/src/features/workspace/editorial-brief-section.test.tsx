import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { DocumentContent, WorkspaceSnapshot } from "@writer-copilot/contracts";
import { mockInvoke } from "@/lib/mock/mock-backend";
import { EditorialBriefSection } from "@/features/workspace/editorial-brief-section";
import type { ReviewSection } from "@/features/workspace/workspace-navigation";

const DEMO_PATH = "~/Documents/Writer Copilot/The Cartographer's Daughter";

async function seedSignal() {
  const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
  const first = workspace.documents[0]!;
  const loaded = (await mockInvoke("load_document", {
    documentId: first.id,
  })) as DocumentContent;
  const content = JSON.stringify({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", text: "It was very cold. It was very dark." }],
      },
    ],
  });
  await mockInvoke("commit_revision", {
    input: {
      documentId: first.id,
      contentJson: content,
      baseRevisionId: loaded.revisionId,
      reason: "manual",
    },
  });
  await mockInvoke("scan_editorial_signals");
  return workspace;
}

function renderSection(
  workspace: WorkspaceSnapshot,
  callbacks: {
    onOpenChapter?: (documentId: string) => void;
    onOpenReviewSection?: (section: ReviewSection) => void;
    onOpenContinuity?: () => void;
  } = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <EditorialBriefSection
        projectId={workspace.project.id}
        onOpenChapter={callbacks.onOpenChapter ?? (() => undefined)}
        onOpenReviewSection={callbacks.onOpenReviewSection ?? (() => undefined)}
        onOpenContinuity={callbacks.onOpenContinuity ?? (() => undefined)}
      />
    </QueryClientProvider>,
  );
}

beforeEach(async () => {
  localStorage.clear();
  await mockInvoke("open_project", { path: DEMO_PATH });
});

describe("EditorialBriefSection", () => {
  it("shows committed metrics, chapter rows, honest copy, and opens a chapter", async () => {
    const workspace = await seedSignal();
    const onOpenChapter = vi.fn();
    const onOpenReviewSection = vi.fn();
    const user = userEvent.setup();
    renderSection(workspace, { onOpenChapter, onOpenReviewSection });

    expect(await screen.findByRole("heading", { name: "Editorial brief" })).toBeInTheDocument();
    expect(screen.getByText(/No AI is used, and nothing is rewritten/)).toBeInTheDocument();
    expect(await screen.findByText("Words")).toBeInTheDocument();
    expect(screen.getByText("Reading time")).toBeInTheDocument();
    expect(await screen.findByText("The Salt Road")).toBeInTheDocument();
    expect(screen.getAllByText(/open signal/i).length).toBeGreaterThan(0);

    await user.click(screen.getByRole("button", { name: "Open signals" }));
    await waitFor(() => expect(onOpenReviewSection).toHaveBeenCalledWith("signals"));

    await user.click(screen.getByRole("button", { name: "Open chapter The Salt Road" }));
    expect(onOpenChapter).toHaveBeenCalledWith(workspace.documents[0]!.id);
  });

  it("shows empty guidance for a new project", async () => {
    await mockInvoke("close_project");
    await mockInvoke("create_project", {
      input: { parentDirectory: "~/Documents/Writer Copilot", name: "Empty Brief" },
    });
    const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
    renderSection(workspace);

    expect(await screen.findByText(/No chapters yet/)).toBeInTheDocument();
    expect(screen.getByText(/No open review work/)).toBeInTheDocument();
  });
});
