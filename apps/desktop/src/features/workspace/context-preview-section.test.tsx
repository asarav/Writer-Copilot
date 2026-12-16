import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { DocumentContent, WorkspaceSnapshot } from "@writer-copilot/contracts";
import { mockInvoke } from "@/lib/mock/mock-backend";
import { ContextPreviewSection } from "@/features/workspace/context-preview-section";

const DEMO_PATH = "~/Documents/Writer Copilot/The Cartographer's Daughter";

function renderSection(workspace: WorkspaceSnapshot) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ContextPreviewSection
        projectId={workspace.project.id}
        documents={workspace.documents}
        activeDocumentId={workspace.documents[0]?.id}
      />
    </QueryClientProvider>,
  );
}

function paragraphContent(text: string): string {
  return JSON.stringify({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  });
}

beforeEach(async () => {
  localStorage.clear();
  await mockInvoke("open_project", { path: DEMO_PATH });
});

describe("ContextPreviewSection", () => {
  it("shows local privacy copy, scope controls, included and excluded sources, and budget", async () => {
    await mockInvoke("update_project_style_profile", {
      input: {
        audience: "Adult readers",
        genres: ["Speculative"],
        pointOfView: "third_limited",
        tense: "past",
        narrativeDistance: "close",
        voiceNotes: "Spare prose.",
        stylePreferences: "",
        avoidList: "",
        contentBoundaries: "",
      },
    });
    await mockInvoke("create_entity", {
      input: { name: "Lantern", kind: "object", description: "A brass harbour lantern." },
    });
    const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
    const user = userEvent.setup();
    renderSection(workspace);

    expect(screen.getByRole("heading", { name: "Context preview" })).toBeInTheDocument();
    expect(screen.getByText("No content leaves this device.")).toBeInTheDocument();
    expect(
      screen.getByText(/It makes no network request, provider call, or model call/),
    ).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Size and budget" })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Selected scope" })).toBeInTheDocument();
    expect(screen.getByText(/Digest:/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Included sources" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Excluded sources" })).toBeInTheDocument();
    expect((await screen.findAllByText(/The Salt Road/)).length).toBeGreaterThan(0);

    // Style profile is included by default, then excluded by scope with a visible reason.
    await user.click(screen.getByText("Style profile", { selector: "summary > span" }));
    expect(await screen.findByText(/Audience: Adult readers/)).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: /^Style profile/ }));
    await waitFor(() =>
      expect(
        screen.queryByText("Style profile", { selector: "summary > span" }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getAllByText("Not included by scope.").length).toBeGreaterThan(0);
    await user.click(screen.getByRole("checkbox", { name: /^Style profile/ }));
    expect(
      await screen.findByText("Style profile", { selector: "summary > span" }),
    ).toBeInTheDocument();

    // Toggling a record flag adds its section and entries, and removing it hides it.
    await user.click(screen.getByRole("checkbox", { name: /^Entities/ }));
    await user.click(await screen.findByText("Entities", { selector: "summary > span" }));
    expect((await screen.findAllByText(/Lantern/)).length).toBeGreaterThan(0);
    await user.click(screen.getByRole("checkbox", { name: /^Entities/ }));
    await waitFor(() =>
      expect(
        screen.queryByText("Entities", { selector: "summary > span" }),
      ).not.toBeInTheDocument(),
    );
  });

  it("changes chapter scope and shows an empty-chapter prompt when none are selected", async () => {
    const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
    const user = userEvent.setup();
    renderSection(workspace);

    await screen.findByRole("heading", { name: "Size and budget" });
    await user.click(screen.getByRole("checkbox", { name: /The Salt Road/ }));
    expect(
      await screen.findByText("Choose at least one chapter to build a context preview."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Size and budget" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: /A Map of Small Lies/ }));
    await screen.findByRole("heading", { name: "Size and budget" });
    await waitFor(() =>
      expect(screen.getByText(/Scope: A Map of Small Lies\./)).toBeInTheDocument(),
    );
  });

  it("shows a large-preview warning and an oversized-scope error", async () => {
    const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
    const first = workspace.documents[0]!;
    let loaded = (await mockInvoke("load_document", {
      documentId: first.id,
    })) as DocumentContent;
    await mockInvoke("commit_revision", {
      input: {
        documentId: first.id,
        contentJson: paragraphContent("a".repeat(10_000)),
        baseRevisionId: loaded.revisionId,
        reason: "manual",
      },
    });
    const user = userEvent.setup();
    const view = renderSection(workspace);
    if (
      (await screen.findByRole("checkbox", { name: /^Style profile/ })).getAttribute(
        "aria-checked",
      ) !== "false"
    ) {
      await user.click(screen.getByRole("checkbox", { name: /^Style profile/ }));
    }
    await user.click(await screen.findByRole("checkbox", { name: /^Editorial brief/ }));
    expect(await screen.findByText("Large preview")).toBeInTheDocument();
    const warningAlert = await screen.findByRole("alert");
    expect(warningAlert).toHaveTextContent(
      "This preview is large: about 2500 tokens. Check the target model's context limit before sending.",
    );
    view.unmount();

    loaded = (await mockInvoke("load_document", {
      documentId: first.id,
    })) as DocumentContent;
    await mockInvoke("commit_revision", {
      input: {
        documentId: first.id,
        contentJson: paragraphContent("a".repeat(50_000)),
        baseRevisionId: loaded.revisionId,
        reason: "manual",
      },
    });
    renderSection(workspace);
    expect(
      await screen.findByText(
        /This scope is too large: about \d+ tokens\. The preview limit is 12000 tokens\. Select fewer chapters or a passage\./,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
