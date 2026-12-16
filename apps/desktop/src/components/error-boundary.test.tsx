import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ErrorBoundary } from "@/components/error-boundary";

function Broken(): never {
  throw new Error("render exploded");
}

describe("ErrorBoundary", () => {
  it("shows a recovery surface when a child throws", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      render(
        <ErrorBoundary>
          <Broken />
        </ErrorBoundary>,
      );
      expect(
        screen.getByRole("heading", { name: "Something went wrong in the writing room." }),
      ).toBeInTheDocument();
      expect(screen.getByText("render exploded")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Reload app" })).toBeInTheDocument();
    } finally {
      consoleError.mockRestore();
    }
  });
});
