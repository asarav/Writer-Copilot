import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PublicationSettings } from "@coauthor/contracts";
import { mockInvoke } from "@/lib/mock/mock-backend";
import { PublicationStudioDialog } from "@/features/workspace/publication-studio-dialog";

function renderDialog() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const onOpenChange = vi.fn();
  const result = render(
    <QueryClientProvider client={client}>
      <PublicationStudioDialog open onOpenChange={onOpenChange} />
    </QueryClientProvider>,
  );
  return { ...result, onOpenChange };
}

beforeEach(async () => {
  localStorage.clear();
  await mockInvoke("open_project", {
    path: "~/Documents/Coauthor/The Cartographer's Daughter",
  });
});

describe("PublicationStudioDialog", () => {
  it("loads defaults, validates, saves, and exports the fields on screen", async () => {
    const user = userEvent.setup();
    renderDialog();
    const dialog = await screen.findByRole("dialog", { name: "Prepare a readable edition." });
    const title = await within(dialog).findByLabelText("Book title");
    expect(title).toHaveValue("The Cartographer's Daughter");
    expect(within(dialog).getByText(/3 chapters · .* words · about \d+ pages/)).toBeInTheDocument();
    expect(
      await within(dialog).findByText(
        "Add an author name for the PDF title page and EPUB metadata.",
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Trade \(6 × 9 in\); 11 pt body; 150% line spacing/),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Export PDF" })).toBeEnabled();

    await user.type(within(dialog).getByLabelText("Author"), "Mara Vale");
    await user.clear(within(dialog).getByLabelText("Language"));
    await user.type(within(dialog).getByLabelText("Language"), "english");
    await user.click(within(dialog).getByRole("button", { name: "Save settings" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Use a language code such as en or en-GB.",
    );

    await user.clear(within(dialog).getByLabelText("Language"));
    await user.type(within(dialog).getByLabelText("Language"), "en-GB");
    await user.selectOptions(within(dialog).getByLabelText("Trim size"), "a5");
    await user.selectOptions(within(dialog).getByLabelText("Body text"), "12");
    await user.selectOptions(within(dialog).getByLabelText("Line spacing"), "160");
    await user.click(within(dialog).getByRole("button", { name: "Export EPUB" }));
    await waitFor(() => expect(within(dialog).getByText(/exports\/.*\.epub/)).toBeInTheDocument());
    expect(within(dialog).getByText("Export ready")).toBeInTheDocument();
    const saved = (await mockInvoke("get_publication_settings")) as PublicationSettings;
    expect(saved.author).toBe("Mara Vale");
    expect(saved.language).toBe("en-GB");
    expect(saved.trimSize).toBe("a5");
    expect(saved.bodyFontSize).toBe(12);
    expect(saved.lineHeight).toBe(160);
    await waitFor(() =>
      expect(
        within(dialog).getByText(/A5 \(148 × 210 mm\); 12 pt body; 160% line spacing/),
      ).toBeInTheDocument(),
    );

    await user.click(within(dialog).getByRole("button", { name: "Save settings" }));
    expect(await within(dialog).findByText("Author name is set.")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Export PDF" }));
    await waitFor(() => expect(within(dialog).getByText(/exports\/.*\.pdf/)).toBeInTheDocument());
  });

  it("shows the inline validation message when saving an empty title", async () => {
    const user = userEvent.setup();
    renderDialog();
    const dialog = await screen.findByRole("dialog", { name: "Prepare a readable edition." });
    const title = await within(dialog).findByLabelText("Book title");
    await user.clear(title);
    await user.click(within(dialog).getByRole("button", { name: "Save settings" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Publication title is required.",
    );
  });
});
