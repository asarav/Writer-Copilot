import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GoToPalette, type GoToDestination } from "@/features/workspace/go-to-palette";

const destinations: GoToDestination[] = [
  {
    id: "chapter-one",
    group: "Chapters",
    label: "The Salt Road",
    hint: "Open chapter",
    keywords: ["chapter"],
    run: vi.fn(),
  },
  {
    id: "tool-entities",
    group: "Tools",
    label: "Entities",
    hint: "Ctrl/Cmd+Shift+E",
    keywords: ["characters"],
    run: vi.fn(),
  },
  {
    id: "narrative-map",
    group: "Narrative structure",
    label: "Map",
    hint: "Narrative structure section",
    keywords: ["locations"],
    run: vi.fn(),
  },
];

function Harness({ onRun }: { onRun?: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open go to
      </button>
      <GoToPalette
        open={open}
        onOpenChange={setOpen}
        destinations={destinations.map((destination) => ({
          ...destination,
          run: () => onRun?.(destination.id),
        }))}
      />
    </>
  );
}

describe("GoToPalette", () => {
  it("filters destinations, moves with arrows, and opens with Enter", async () => {
    const user = userEvent.setup();
    const onRun = vi.fn();
    render(<Harness onRun={onRun} />);

    await user.click(screen.getByRole("button", { name: "Open go to" }));
    const dialog = await screen.findByRole("dialog", { name: "Go to" });
    const input = screen.getByRole("combobox", { name: "Find a destination" });
    expect(input).toHaveFocus();
    expect(screen.getAllByRole("option")).toHaveLength(3);

    await user.type(input, "loc");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(screen.getByRole("option", { name: /Map/ })).toHaveAttribute("aria-selected", "true");

    await user.clear(input);
    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(screen.getByRole("option", { name: /Map/ })).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{Enter}");
    await waitFor(() => expect(onRun).toHaveBeenCalledWith("narrative-map"));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Go to" })).not.toBeInTheDocument(),
    );
    expect(dialog).not.toBeInTheDocument();
  });

  it("shows no-match copy and returns focus to the opener on Escape", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const opener = screen.getByRole("button", { name: "Open go to" });
    await user.click(opener);
    const input = await screen.findByRole("combobox", { name: "Find a destination" });
    await user.type(input, "zzzz");
    expect(screen.getByText("No destinations match.")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Go to" })).not.toBeInTheDocument(),
    );
    expect(opener).toHaveFocus();
  });
});
