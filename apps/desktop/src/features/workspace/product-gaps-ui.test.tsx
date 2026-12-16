import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { RecordSearchResult, SearchRecordsResult } from "@writer-copilot/contracts";
import { GoToPalette } from "@/features/workspace/go-to-palette";
import { StartHereCard } from "@/features/workspace/start-here-card";
import { EditorialSignalsSection } from "@/features/workspace/editorial-signals-section";
import { mockInvoke } from "@/lib/mock/mock-backend";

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
    const intentional = (await screen.findAllByRole("button", { name: "Mark intentional" }))[0]!;
    await user.click(intentional);
    await waitFor(() => expect(screen.getByText(/Intentional 1/i)).toBeInTheDocument());
    const dismiss = (await screen.findAllByRole("button", { name: "Dismiss" }))[0]!;
    await user.click(dismiss);
    await waitFor(() => expect(screen.getByText(/Dismissed 1/i)).toBeInTheDocument());
  });
});
