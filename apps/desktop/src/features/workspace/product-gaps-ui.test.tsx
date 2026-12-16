import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type {
  DocumentSummary,
  ProjectSummary,
  RecordSearchResult,
  SearchRecordsResult,
} from "@writer-copilot/contracts";
import { GoToPalette } from "@/features/workspace/go-to-palette";
import { StartHereCard } from "@/features/workspace/start-here-card";
import { EditorialSignalsSection } from "@/features/workspace/editorial-signals-section";
import { ProjectArchiveActions } from "@/features/workspace/project-archive-dialog";
import { ProjectLifecycleActions } from "@/features/workspace/project-lifecycle-dialog";
import { BatchReviewDialog } from "@/features/workspace/batch-review-dialog";
import { SplitChapterDialog } from "@/features/workspace/split-chapter-dialog";
import { mockInvoke } from "@/lib/mock/mock-backend";

function testClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
}

const record: RecordSearchResult = {
  id: "entity-1",
  kind: "entity",
  kindLabel: "Entity",
  title: "Mara",
  summary: "Cartographer",
  surface: "entities",
  matchedField: "title",
};

function PaletteHarness({ onSelect }: { onSelect: (result: RecordSearchResult) => void }) {
  const [open, setOpen] = useState(true);
  return (
    <GoToPalette
      open={open}
      onOpenChange={setOpen}
      destinations={[]}
      recordSearch={async (): Promise<SearchRecordsResult> => ({
        items: [record],
        total: 1,
        limit: 20,
      })}
      onRecordSelect={onSelect}
    />
  );
}

beforeEach(() => {
  localStorage.clear();
});

describe("product gap UI", () => {
  it("searches records in Go to and opens a selected record with Enter", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<PaletteHarness onSelect={onSelect} />);
    const input = screen.getByRole("combobox", { name: "Find a destination" });
    await user.type(input, "mar");
    const option = await screen.findByRole("option", { name: /Mara/i });
    expect(option).toBeInTheDocument();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(onSelect).toHaveBeenCalledWith(record));
  });

  it("shows honest local copy, glossary terms, and remembers card dismissal", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<StartHereCard projectId="project-1" documentCount={1} />);
    expect(screen.getByText(/No AI runs by default/i)).toBeInTheDocument();
    expect(screen.getByText(/5\. Export or archive\./)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Terms" }));
    const dialog = screen.getByRole("dialog", { name: "Terms" });
    expect(dialog).toHaveTextContent("Canon");
    expect(dialog).toHaveTextContent("Rights");
    expect(dialog).toHaveTextContent("Evidence");
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Dismiss Start here card" }));
    expect(screen.getByText("Start here card dismissed")).toBeInTheDocument();
    unmount();
    render(<StartHereCard projectId="project-1" documentCount={1} />);
    expect(screen.getByText("Start here card dismissed")).toBeInTheDocument();
    render(<StartHereCard projectId="project-empty" documentCount={0} />);
    expect(screen.getByText(/5\. Start writing or import\./)).toBeInTheDocument();
  });

  it("scans, opens source, marks intentional, and dismisses editorial signals", async () => {
    localStorage.clear();
    await mockInvoke("open_project", {
      path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
    });
    const workspace = (await mockInvoke("get_workspace")) as {
      documents: Array<{ id: string }>;
    };
    const chapter = workspace.documents[0]!;
    const loaded = (await mockInvoke("load_document", { documentId: chapter.id })) as {
      revisionId: string | null;
    };
    await mockInvoke("commit_revision", {
      input: {
        documentId: chapter.id,
        contentJson: JSON.stringify({
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "It was very cold in the very long harbour." }],
            },
          ],
        }),
        baseRevisionId: loaded.revisionId,
        reason: "manual",
      },
    });
    const user = userEvent.setup();
    const onOpenSource = vi.fn();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <EditorialSignalsSection onOpenSource={onOpenSource} />
      </QueryClientProvider>,
    );
    await user.click(await screen.findByRole("button", { name: "Scan committed text" }));
    expect(await screen.findByText(/Scan complete/i)).toBeInTheDocument();
    const sourceButtons = await screen.findAllByRole("button", { name: "Open source" });
    await user.click(sourceButtons[0]!);
    expect(onOpenSource).toHaveBeenCalled();
    const chapterButton = (await screen.findAllByRole("button", { name: "Open chapter" }))[0]!;
    await user.click(chapterButton);
    expect(onOpenSource).toHaveBeenLastCalledWith(
      expect.objectContaining({ noSearch: true, charStart: null, charEnd: null }),
    );
    const intentional = (await screen.findAllByRole("button", { name: "Mark intentional" }))[0]!;
    await user.click(intentional);
    await waitFor(() => expect(screen.getByText(/Intentional 1/i)).toBeInTheDocument());
    const dismiss = (await screen.findAllByRole("button", { name: "Dismiss" }))[0]!;
    await user.click(dismiss);
    await waitFor(() => expect(screen.getByText(/Dismissed 1/i)).toBeInTheDocument());
  });

  it("exports and restores a project archive after closing the open project", async () => {
    await mockInvoke("open_project", {
      path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
    });
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={testClient()}>
        <ProjectArchiveActions />
      </QueryClientProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Export project archive" }));
    expect(await screen.findByText(/Archive ready:/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Import project archive" }));
    const dialog = screen.getByRole("dialog", { name: "Import a project archive" });
    await user.type(
      within(dialog).getByLabelText("Archive file"),
      "exports/restored-book.wcparchive",
    );
    await user.click(within(dialog).getByRole("button", { name: "Check archive" }));
    expect(await within(dialog).findByText("restored book")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Import archive" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Import a project archive" }),
      ).not.toBeInTheDocument(),
    );
    expect(await mockInvoke("current_project")).toMatchObject({ name: "restored book" });
  });

  it("uses a sample archive in the browser preview without typing a path", async () => {
    await mockInvoke("open_project", {
      path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
    });
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={testClient()}>
        <ProjectArchiveActions />
      </QueryClientProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Import project archive" }));
    const dialog = screen.getByRole("dialog", { name: "Import a project archive" });
    await user.click(within(dialog).getByRole("button", { name: "Use sample archive" }));
    expect(await within(dialog).findByText("sample project")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Archive file")).toHaveValue(
      "exports/sample-project.wcparchive",
    );
  });

  it("disables duplicate actions until the name and destination folder are present", async () => {
    await mockInvoke("open_project", {
      path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
    });
    const project = (await mockInvoke("current_project")) as ProjectSummary;
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={testClient()}>
        <ProjectLifecycleActions project={project} />
      </QueryClientProvider>,
    );
    await user.click(screen.getByRole("button", { name: /^Duplicate$/ }));
    const dialog = screen.getByRole("dialog", { name: "Duplicate project" });
    const create = within(dialog).getByRole("button", { name: "Create copy" });
    expect(create).toBeEnabled();
    await user.clear(within(dialog).getByLabelText("Destination folder"));
    expect(within(dialog).getByText("Enter a destination folder.")).toBeInTheDocument();
    expect(create).toBeDisabled();
    await user.type(within(dialog).getByLabelText("Destination folder"), "/tmp");
    await user.clear(within(dialog).getByLabelText("New project name"));
    expect(create).toBeDisabled();
    await user.type(within(dialog).getByLabelText("New project name"), "Copy");
    expect(create).toBeEnabled();
  });

  it("renames a project from lifecycle actions without changing its folder", async () => {
    await mockInvoke("open_project", {
      path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
    });
    const project = (await mockInvoke("current_project")) as ProjectSummary;
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={testClient()}>
        <ProjectLifecycleActions project={project} />
      </QueryClientProvider>,
    );
    await user.click(screen.getByRole("button", { name: /^Rename$/ }));
    const dialog = screen.getByRole("dialog", { name: "Rename project" });
    await user.clear(within(dialog).getByLabelText("Project name"));
    await user.type(within(dialog).getByLabelText("Project name"), "Renamed in test");
    await user.click(within(dialog).getByRole("button", { name: "Rename project" }));
    expect(await screen.findByText(/Project renamed/i)).toBeInTheDocument();
    expect(await mockInvoke("current_project")).toMatchObject({
      name: "Renamed in test",
      path: project.path,
    });
  });

  it("prefills a split title and explains why an empty title cannot be submitted", async () => {
    await mockInvoke("open_project", {
      path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
    });
    const workspace = (await mockInvoke("get_workspace")) as {
      documents: DocumentSummary[];
    };
    const chapter = workspace.documents[0]!;
    const loaded = (await mockInvoke("load_document", { documentId: chapter.id })) as {
      revisionId: string | null;
    };
    await mockInvoke("commit_revision", {
      input: {
        documentId: chapter.id,
        contentJson: JSON.stringify({
          type: "doc",
          content: [
            { type: "paragraph", content: [{ type: "text", text: "First paragraph." }] },
            { type: "paragraph", content: [{ type: "text", text: "Second paragraph." }] },
          ],
        }),
        baseRevisionId: loaded.revisionId,
        reason: "manual",
      },
    });
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={testClient()}>
        <SplitChapterDialog open onOpenChange={vi.fn()} documents={workspace.documents} />
      </QueryClientProvider>,
    );
    const title = screen.getByLabelText("New chapter title");
    const submit = screen.getByRole("button", { name: "Split chapter" });
    await waitFor(() => expect(title).toHaveValue("The Salt Road continued"));
    await waitFor(() => expect(submit).toBeEnabled());
    await user.clear(title);
    expect(screen.getByText("Enter a title for the new chapter.")).toBeInTheDocument();
    expect(submit).toBeDisabled();
  });

  it("shows per-item batch outcomes and runs the confirmed action with a note", async () => {
    const user = userEvent.setup();
    const onRun = vi.fn().mockResolvedValue({
      updated: 1,
      skipped: 1,
      failed: 0,
      outcomes: [
        { kind: "mention", id: "mention-1", status: "updated", reason: null },
        {
          kind: "scene_proposal",
          id: "proposal-1",
          status: "skipped",
          reason: "Needs an unambiguous record first.",
        },
      ],
    });
    const onDone = vi.fn();
    render(
      <BatchReviewDialog
        open
        onOpenChange={vi.fn()}
        labels={{ "mention:mention-1": "Mention in The Salt Road: “The tide went out”" }}
        title="Reject selected review items"
        description="Each selected item is reviewed separately."
        confirmLabel="Reject selected"
        skippedHelp="Some items may be skipped."
        onRun={onRun}
        onDone={onDone}
      />,
    );
    await user.type(screen.getByLabelText(/Optional note/i), "Batch note");
    await user.click(screen.getByRole("button", { name: "Reject selected" }));
    expect(await screen.findByRole("status")).toHaveTextContent("1 updated · 1 skipped · 0 failed");
    expect(onRun).toHaveBeenCalledWith("Batch note");
    expect(onDone).toHaveBeenCalled();
    expect(screen.getByText("Mention in The Salt Road: “The tide went out”")).toBeInTheDocument();
    expect(screen.getByText("Needs an unambiguous record first.")).toBeInTheDocument();
  });
});
