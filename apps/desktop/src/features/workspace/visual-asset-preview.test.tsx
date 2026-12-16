import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { VisualAsset } from "@writer-copilot/contracts";
import { mockInvoke } from "@/lib/mock/mock-backend";
import { VisualAssetPreview } from "@/features/workspace/visual-asset-card";

const failing = vi.hoisted(() => ({ failContent: true, contentCalls: 0 }));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    command: vi.fn(async (name: string, args: unknown) => {
      if (name === "get_visual_asset_content") {
        failing.contentCalls += 1;
        if (failing.failContent) {
          throw new Error("Preview request failed");
        }
      }
      return actual.command(name as never, args as never);
    }),
  };
});

beforeEach(async () => {
  localStorage.clear();
  failing.failContent = true;
  failing.contentCalls = 0;
  await mockInvoke("open_project", {
    path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
  });
});

describe("VisualAssetPreview content errors", () => {
  it("shows a visible error with retry on the card and in detail", async () => {
    const user = userEvent.setup();
    const assets = (await mockInvoke("list_visual_assets")) as VisualAsset[];
    const asset = assets.find((entry) => entry.title === "Mara at the tideline")!;
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <VisualAssetPreview asset={asset} detail />
      </QueryClientProvider>,
    );
    expect(await screen.findByText("Could not load image preview")).toBeInTheDocument();
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Preview request failed");
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    const retry = screen.getByRole("button", { name: "Retry preview" });
    await waitFor(() => expect(failing.contentCalls).toBe(1));
    failing.failContent = false;
    await user.click(retry);
    expect(
      await screen.findByRole("img", { name: asset.altText ?? asset.title }),
    ).toBeInTheDocument();
    expect(failing.contentCalls).toBe(2);
  });
});
