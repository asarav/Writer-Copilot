import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { mockInvoke } from "@/lib/mock/mock-backend";
import { ExportDialog } from "@/features/workspace/export-dialog";

beforeEach(async () => {
  localStorage.clear();
  await mockInvoke("open_project", {
    path: "~/Documents/Coauthor/The Cartographer's Daughter",
  });
});

describe("ExportDialog", () => {
  it("shows PDF setup, links to Publication studio, and clears a stale result on format change", async () => {
    const user = userEvent.setup();
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const onOpenPublicationStudio = vi.fn();
    render(
      <QueryClientProvider client={client}>
        <ExportDialog
          open
          onOpenChange={vi.fn()}
          onOpenPublicationStudio={onOpenPublicationStudio}
        />
      </QueryClientProvider>,
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Export the committed manuscript.",
    });
    expect(within(dialog).queryByText("Publication setup")).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Export project" }));
    await waitFor(() => expect(within(dialog).getByText(/exports\/.*\.md/)).toBeInTheDocument());

    await user.click(within(dialog).getByRole("radio", { name: /PDF/ }));
    expect(within(dialog).queryByText("Export ready")).not.toBeInTheDocument();
    expect(await within(dialog).findByText("Publication setup")).toBeInTheDocument();
    expect(await within(dialog).findByText("The Cartographer's Daughter")).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Trade \(6 × 9 in\) · 11 pt body · 150% line spacing/),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        /Add an author name in Publication studio for the PDF title page and EPUB metadata\./,
      ),
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Publication studio…" }));
    expect(onOpenPublicationStudio).toHaveBeenCalledTimes(1);
  });
});
