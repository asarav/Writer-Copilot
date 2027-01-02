import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { DocumentSummary, ResearchNote, ResearchSource } from "@coauthor/contracts";
import { mockInvoke } from "@/lib/mock/mock-backend";
import { ResearchView } from "@/features/workspace/research-view";

function renderResearch(documents: DocumentSummary[]) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const onOpenChapter = vi.fn();
  const onOpenEntity = vi.fn();
  const onOpenScene = vi.fn();
  const onOpenEvent = vi.fn();
  const result = render(
    <QueryClientProvider client={client}>
      <ResearchView
        documents={documents}
        onOpenChapter={onOpenChapter}
        onOpenEntity={onOpenEntity}
        onOpenScene={onOpenScene}
        onOpenEvent={onOpenEvent}
      />
    </QueryClientProvider>,
  );
  return { ...result, onOpenChapter, onOpenEntity, onOpenScene, onOpenEvent };
}

beforeEach(async () => {
  localStorage.clear();
  await mockInvoke("open_project", {
    path: "~/Documents/Coauthor/The Cartographer's Daughter",
  });
});

describe("ResearchView", () => {
  it("shows seeded notes and sources, copies, links, filters, validates, saves, and archives", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    const workspace = (await mockInvoke("get_workspace")) as { documents: DocumentSummary[] };
    const { onOpenEntity } = renderResearch(workspace.documents);

    expect(await screen.findByRole("heading", { name: "Research" })).toBeInTheDocument();
    const seeded = await screen.findByRole("listitem", {
      name: "Research note: Harbour light and the inland road",
    });
    expect(within(seeded).getByText("Certainty: Possible")).toBeInTheDocument();
    expect(within(seeded).getByText("1 source")).toBeInTheDocument();
    expect(within(seeded).getByText(/Box 4|p\. 12/)).toBeInTheDocument();
    expect(within(seeded).getByText("1 source")).toBeInTheDocument();

    await user.click(within(seeded).getByRole("button", { name: "Open entity: Saltmere" }));
    expect(onOpenEntity).toHaveBeenCalledWith(expect.any(String));

    await user.click(within(seeded).getByRole("button", { name: "Copy note" }));
    expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining("Harbour light and the inland road"),
    );
    expect(await screen.findByText("Research note copied.")).toBeInTheDocument();

    const certainty = screen.getByLabelText("Filter by certainty");
    await user.selectOptions(certainty, "certain");
    expect(await screen.findByText("No research notes match these filters.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));

    await user.click(screen.getByRole("button", { name: "Add research note" }));
    let dialog = screen.getByRole("dialog", { name: "Add research note" });
    await waitFor(() => expect(within(dialog).getByLabelText("Title")).toHaveFocus());
    await user.click(within(dialog).getByRole("button", { name: "Save note" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Enter a research note title before saving.",
    );
    await user.type(within(dialog).getByLabelText("Title"), "Quay light");
    await user.type(
      within(dialog).getByLabelText("Finding"),
      "The quay light is older than the chart.",
    );
    await user.click(
      within(dialog).getByRole("checkbox", { name: "Saltmere harbour survey notes" }),
    );
    await user.type(within(dialog).getByLabelText("Link locator"), "p. 14");
    await user.type(
      within(dialog).getByLabelText("Excerpt"),
      "The quay light burned through the fog.",
    );
    await user.click(within(dialog).getByRole("checkbox", { name: /Chapter The Salt Road/ }));
    await user.keyboard("{Control>}{Enter}{/Control}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    const added = await screen.findByRole("listitem", { name: "Research note: Quay light" });
    expect(added).toHaveTextContent("p. 14");
    expect(
      within(added).getByRole("button", { name: /Open chapter: The Salt Road/ }),
    ).toBeInTheDocument();

    await user.click(within(added).getByRole("button", { name: "Edit" }));
    dialog = screen.getByRole("dialog", { name: "Edit research note" });
    await user.clear(within(dialog).getByLabelText("Title"));
    await user.type(within(dialog).getByLabelText("Title"), "Quay light revised");
    await user.click(within(dialog).getByRole("button", { name: "Save note" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const edited = await screen.findByRole("listitem", {
      name: "Research note: Quay light revised",
    });
    await user.click(within(edited).getByRole("button", { name: "Archive" }));
    const confirm = screen.getByRole("dialog", { name: "Archive this note?" });
    await user.click(within(confirm).getByRole("button", { name: "Archive" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("listitem", { name: "Research note: Quay light revised" }),
      ).not.toBeInTheDocument(),
    );

    await user.click(screen.getByRole("button", { name: "Sources" }));
    const sourceCard = await screen.findByRole("listitem", {
      name: "Research source: Saltmere harbour survey notes",
    });
    expect(
      within(sourceCard).getAllByText("Archive", { exact: true }).length,
    ).toBeGreaterThanOrEqual(1);
    expect(within(sourceCard).getByText(/https:\/\/example\.invalid/)).toBeInTheDocument();
    await user.click(within(sourceCard).getByRole("button", { name: "Copy citation" }));
    expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining("Saltmere harbour survey notes"),
    );
    expect(await screen.findByText("Source citation copied.")).toBeInTheDocument();

    await user.click(within(sourceCard).getByRole("button", { name: "Edit" }));
    dialog = screen.getByRole("dialog", { name: "Edit source" });
    await user.clear(within(dialog).getByLabelText("Title"));
    await user.type(within(dialog).getByLabelText("Title"), "Revised survey");
    await user.click(within(dialog).getByRole("button", { name: "Save source" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const revised = await screen.findByRole("listitem", {
      name: "Research source: Revised survey",
    });
    await user.click(within(revised).getByRole("button", { name: "Archive" }));
    const confirmSource = screen.getByRole("dialog", { name: "Archive this source?" });
    await user.click(within(confirmSource).getByRole("button", { name: "Archive" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("listitem", { name: "Research source: Revised survey" }),
      ).not.toBeInTheDocument(),
    );
  });

  it("jumps from a note to its linked source", async () => {
    const user = userEvent.setup();
    const workspace = (await mockInvoke("get_workspace")) as { documents: DocumentSummary[] };
    const source = (await mockInvoke("save_research_source", {
      input: {
        sourceId: null,
        title: "Jump target source",
        sourceType: "article",
        author: "A. Writer",
        publisher: "",
        url: "",
        publishedLabel: "",
        accessedLabel: "",
        locator: "p. 4",
        summary: "",
        certainty: "likely",
        qualityNote: "",
      },
    })) as ResearchSource;
    const note = (await mockInvoke("save_research_note", {
      input: {
        noteId: null,
        title: "Jump target note",
        question: "",
        finding: "Finding for the jump target.",
        intendedUse: "",
        certainty: "possible",
        uncertainty: "",
        sources: [{ sourceId: source.id, locator: "p. 5", excerpt: "Quoted line." }],
        links: [],
      },
    })) as ResearchNote;
    renderResearch(workspace.documents);
    const noteCard = await screen.findByRole("listitem", { name: `Research note: ${note.title}` });
    await user.click(
      within(noteCard).getByRole("button", { name: `Show source: ${source.title}` }),
    );
    expect(screen.getByRole("button", { name: "Sources" })).toHaveAttribute("aria-pressed", "true");
    const sourceCard = await screen.findByRole("listitem", {
      name: `Research source: ${source.title}`,
    });
    await waitFor(() => expect(sourceCard).toHaveFocus());
  });
});
