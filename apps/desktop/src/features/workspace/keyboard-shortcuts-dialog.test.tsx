import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { KeyboardShortcutsDialog } from "@/features/workspace/keyboard-shortcuts-dialog";

describe("KeyboardShortcutsDialog", () => {
  it("lists writing, navigation, and dialog shortcuts", () => {
    render(<KeyboardShortcutsDialog open onOpenChange={() => undefined} />);
    expect(screen.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeInTheDocument();
    const shortcutList = screen.getByRole("region", { name: "Shortcut list" });
    expect(shortcutList).toHaveAttribute("tabindex", "0");
    expect(screen.getByText("Commit a revision of the open chapter")).toBeInTheDocument();
    expect(
      screen.getByText("Focus search or filters in the open list or board view"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Move through lists, story graph nodes, map locations, and Project tabs"),
    ).toBeInTheDocument();
    expect(screen.getByText("Open the Go-to palette")).toBeInTheDocument();
    expect(screen.getByText("Open Entities")).toBeInTheDocument();
    expect(screen.getByText("Save the open dialog")).toBeInTheDocument();
    expect(screen.getByText("Show this shortcut guide")).toBeInTheDocument();
    expect(screen.getAllByText("Esc").length).toBeGreaterThan(0);
    expect(screen.queryByText("Ctrl/Cmd")).not.toBeInTheDocument();
    expect(screen.getAllByText("Ctrl").length).toBeGreaterThan(0);
  });
});
