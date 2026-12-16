import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HomeScreen } from "@/features/projects/home-screen";

function renderHome() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <HomeScreen />
    </QueryClientProvider>,
  );
}

describe("HomeScreen", () => {
  it("presents the local-first promise and recent projects", async () => {
    renderHome();

    expect(screen.getByRole("heading", { name: /Write the thing/i })).toBeInTheDocument();
    expect(await screen.findByText("The Cartographer's Daughter")).toBeInTheDocument();
    expect(screen.queryByText("1 project")).not.toBeInTheDocument();
    expect(screen.getByText(/Offline by default/i)).toBeInTheDocument();
    expect(screen.getByText(/History that stays/i)).toBeInTheDocument();
  });

  it("opens the new project dialog and validates an empty name", async () => {
    const user = userEvent.setup();
    renderHome();

    await user.click(screen.getByRole("button", { name: /new project/i }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toBeInTheDocument();
    expect(screen.getByLabelText(/project name/i)).toHaveFocus();

    await user.click(screen.getByRole("button", { name: /create project/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/give the project a name/i);
  });
});
