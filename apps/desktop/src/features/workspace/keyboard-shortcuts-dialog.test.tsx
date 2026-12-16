import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { KeyboardShortcutsDialog } from "@/features/workspace/keyboard-shortcuts-dialog";

describe("KeyboardShortcutsDialog", () => {
  it("lists writing, navigation, and dialog shortcuts", () => {
    render(<KeyboardShortcutsDialog open onOpenChange={() => undefined} />);
    expect(screen.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeInTheDocument();
    expect(screen.getByText("Commit a revision of the open chapter")).toBeInTheDocument();
    expect(
      screen.getByText("Filter the entity, scene, event, visual, or story map list"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Move through lists, story graph nodes, and Project tabs"),
    ).toBeInTheDocument();
    expect(screen.getByText("Save the open dialog")).toBeInTheDocument();
    expect(screen.getByText("Show this shortcut guide")).toBeInTheDocument();
    expect(screen.getAllByText("Esc").length).toBeGreaterThan(0);
  });
});
