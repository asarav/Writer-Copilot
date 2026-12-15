import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { DocumentSummary } from "@writer-copilot/contracts";
import { mockInvoke } from "@/lib/mock/mock-backend";
import { WorldRulesView } from "@/features/workspace/world-rules-view";

function renderRules(documents: DocumentSummary[]) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <WorldRulesView documents={documents} onOpenSource={() => undefined} />
    </QueryClientProvider>,
  );
}

beforeEach(async () => {
  localStorage.clear();
  await mockInvoke("open_project", {
    path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
  });
});

describe("WorldRulesView", () => {
  it("adds, filters, reviews, edits, supersedes, archives, and manages exceptions, interpretations, and evidence", async () => {
    const user = userEvent.setup();
    const workspace = (await mockInvoke("get_workspace")) as { documents: DocumentSummary[] };
    renderRules(workspace.documents);
    expect(await screen.findByText(/No world rules recorded yet/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "World rules" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add rule" }));
    let dialog = screen.getByRole("dialog", { name: "Add a world rule." });
    await waitFor(() => expect(within(dialog).getByLabelText("Title")).toHaveFocus());
    const submit = within(dialog).getByRole("button", { name: "Add rule" });
    expect(submit).toBeDisabled();
    await user.type(within(dialog).getByLabelText("Title"), "Tide law");
    await user.type(within(dialog).getByLabelText("Statement"), "No boat enters after dusk.");
    await user.selectOptions(within(dialog).getByLabelText("Kind"), "legal");
    await user.selectOptions(within(dialog).getByLabelText("Scope"), "custom");
    expect(submit).toBeDisabled();
    await user.type(within(dialog).getByLabelText("Custom scope"), "inside the harbour");
    await user.selectOptions(within(dialog).getByLabelText("Certainty"), "disputed");
    await waitFor(() => expect(submit).toBeEnabled());
    await user.keyboard("{Control>}{Enter}{/Control}");
    await waitFor(() => expect(dialog).not.toBeInTheDocument());

    let card = await screen.findByRole("listitem", { name: "World rule: Tide law" });
    expect(within(card).getByText("Legal")).toBeInTheDocument();
    expect(within(card).getByText("Scope · inside the harbour")).toBeInTheDocument();
    expect(within(card).getByText("Disputed")).toBeInTheDocument();
    expect(
      within(screen.getByRole("group", { name: "Filter world rules by status" })).getByRole(
        "button",
        { name: "All · 1" },
      ),
    ).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "Rejected · 0" }));
    expect(await screen.findByText("No rules match this filter.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show all statuses" }));
    card = await screen.findByRole("listitem", { name: "World rule: Tide law" });

    await user.click(within(card).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(within(card).getByText("Confirmed")).toBeInTheDocument());
    expect(within(card).queryByRole("button", { name: "Confirm" })).not.toBeInTheDocument();

    await user.click(within(card).getByRole("button", { name: "Edit" }));
    dialog = screen.getByRole("dialog", { name: "Edit world rule." });
    await waitFor(() => expect(within(dialog).getByLabelText("Title")).toHaveFocus());
    await user.clear(within(dialog).getByLabelText("Title"));
    await user.type(within(dialog).getByLabelText("Title"), "Tide law revised");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await waitFor(() => expect(within(card).getByRole("button", { name: "Edit" })).toHaveFocus());
    await user.click(within(card).getByRole("button", { name: "Edit" }));
    dialog = screen.getByRole("dialog", { name: "Edit world rule." });
    await waitFor(() => expect(within(dialog).getByLabelText("Title")).toHaveFocus());
    await user.clear(within(dialog).getByLabelText("Title"));
    await user.type(within(dialog).getByLabelText("Title"), "Tide law revised");
    await user.click(within(dialog).getByRole("button", { name: "Save rule" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(await screen.findByText("Tide law revised")).toBeInTheDocument();
    const revisedCard = await screen.findByRole("listitem", {
      name: "World rule: Tide law revised",
    });
    expect(within(revisedCard).getByText("Unreviewed")).toBeInTheDocument();

    await user.click(within(revisedCard).getByRole("button", { name: "Add exception" }));
    dialog = screen.getByRole("dialog", { name: "Add rule exception." });
    await waitFor(() => expect(within(dialog).getByLabelText("Description")).toHaveFocus());
    await user.type(within(dialog).getByLabelText("Description"), "Storm emergency passage.");
    await user.keyboard("{Control>}{Enter}{/Control}");
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(await screen.findByText("Storm emergency passage.")).toBeInTheDocument();
    await user.click(within(revisedCard).getByRole("button", { name: "Edit exception" }));
    dialog = screen.getByRole("dialog", { name: "Edit rule exception." });
    await user.clear(within(dialog).getByLabelText("Description"));
    await user.type(within(dialog).getByLabelText("Description"), "Storm passage only.");
    await user.click(within(dialog).getByRole("button", { name: "Save exception" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(await screen.findByText("Storm passage only.")).toBeInTheDocument();
    await user.click(within(revisedCard).getByRole("button", { name: "Archive exception" }));
    dialog = screen.getByRole("dialog", { name: "Archive this exception?" });
    await user.click(within(dialog).getByRole("button", { name: "Archive entry" }));
    await waitFor(() => expect(screen.queryByText("Storm passage only.")).not.toBeInTheDocument());

    await user.click(within(revisedCard).getByRole("button", { name: "Add interpretation" }));
    dialog = screen.getByRole("dialog", { name: "Add interpretation." });
    await waitFor(() => expect(within(dialog).getByLabelText("Label")).toHaveFocus());
    await user.type(within(dialog).getByLabelText("Label"), "Wartime reading");
    await user.type(within(dialog).getByLabelText("Interpretation"), "Only during declared war.");
    await user.selectOptions(within(dialog).getByLabelText("Certainty"), "possible");
    await user.click(within(dialog).getByRole("button", { name: "Add interpretation" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(await screen.findByText("Wartime reading")).toBeInTheDocument();
    await user.click(within(revisedCard).getByRole("button", { name: "Edit interpretation" }));
    dialog = screen.getByRole("dialog", { name: "Edit interpretation." });
    await user.clear(within(dialog).getByLabelText("Label"));
    await user.type(within(dialog).getByLabelText("Label"), "Wartime rule");
    await user.click(within(dialog).getByRole("button", { name: "Save interpretation" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(await screen.findByText("Wartime rule")).toBeInTheDocument();

    await user.click(within(revisedCard).getByRole("button", { name: "Attach" }));
    dialog = screen.getByRole("dialog", { name: "Attach evidence." });
    await user.click(await within(dialog).findByRole("button", { name: "Attach evidence" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(await within(revisedCard).findByText(/The tide went out at dawn/)).toBeInTheDocument();
    await user.click(
      within(revisedCard).getByRole("button", { name: "Remove evidence from The Salt Road" }),
    );
    await waitFor(() =>
      expect(within(revisedCard).queryByText(/The tide went out at dawn/)).not.toBeInTheDocument(),
    );

    await user.click(within(revisedCard).getByRole("button", { name: "Supersede" }));
    dialog = screen.getByRole("dialog", { name: "Supersede this world rule?" });
    await user.click(within(dialog).getByRole("button", { name: "Supersede rule" }));
    await waitFor(() => expect(within(revisedCard).getByText("Superseded")).toBeInTheDocument());
    expect(within(revisedCard).getByText("Superseded rules are read-only.")).toBeInTheDocument();
    expect(
      within(revisedCard).queryByRole("button", { name: "Add exception" }),
    ).not.toBeInTheDocument();
    expect(within(revisedCard).queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();

    expect(within(revisedCard).queryByRole("button", { name: "Archive" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add rule" }));
    dialog = screen.getByRole("dialog", { name: "Add a world rule." });
    await waitFor(() => expect(within(dialog).getByLabelText("Title")).toHaveFocus());
    await user.type(within(dialog).getByLabelText("Title"), "Temporary rule");
    await user.type(within(dialog).getByLabelText("Statement"), "Temporary statement.");
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: "Add rule" })).toBeEnabled(),
    );
    await user.click(within(dialog).getByRole("button", { name: "Add rule" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    const tempCard = await screen.findByRole("listitem", { name: "World rule: Temporary rule" });
    await user.click(within(tempCard).getByRole("button", { name: "Archive" }));
    dialog = screen.getByRole("dialog", { name: "Archive this world rule?" });
    await user.click(within(dialog).getByRole("button", { name: "Archive rule" }));
    await waitFor(() => expect(screen.queryByText("Temporary rule")).not.toBeInTheDocument());
    expect(screen.getByText("Tide law revised")).toBeInTheDocument();
  }, 20000);
});
