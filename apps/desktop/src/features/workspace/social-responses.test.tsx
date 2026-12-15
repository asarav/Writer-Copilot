import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { EntitySummary, NarrativeEvent, WorkspaceSnapshot } from "@writer-copilot/contracts";
import { mockInvoke } from "@/lib/mock/mock-backend";
import { ScenesAndEventsDrawer } from "@/features/workspace/scenes-and-events-drawer";
import { SocialResponsesSection } from "@/features/workspace/social-responses-section";

function client() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
}

beforeEach(async () => {
  localStorage.clear();
  await mockInvoke("open_project", {
    path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
  });
});

describe("Social responses", () => {
  it("records, reviews, edits, supersedes, archives, and attaches evidence from an event record", async () => {
    const user = userEvent.setup();
    const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
    render(
      <QueryClientProvider client={client()}>
        <ScenesAndEventsDrawer
          open
          onOpenChange={() => undefined}
          documents={workspace.documents}
          view="events"
          onViewChange={() => undefined}
          onOpenSource={() => undefined}
        />
      </QueryClientProvider>,
    );
    await user.click(await screen.findByRole("button", { name: /^The boat returns/ }));
    const heading = await screen.findByRole("heading", { name: "Social responses" });
    const section = heading.closest("section")!;
    expect(await within(section).findByText(/No social responses yet/)).toBeInTheDocument();
    await user.click(within(section).getByRole("button", { name: "Add response" }));
    let dialog = screen.getByRole("dialog", { name: "Add a social response." });
    await waitFor(() => expect(within(dialog).getByLabelText("Responder label")).toHaveFocus());
    const eventSelect = within(dialog).getByLabelText("Event");
    expect(eventSelect).toBeDisabled();
    expect(eventSelect).not.toHaveValue("");
    await user.type(within(dialog).getByLabelText("Responder label"), "Quay fishermen");
    await user.type(within(dialog).getByLabelText("Summary"), "They wait to see what happens.");
    await user.selectOptions(within(dialog).getByLabelText("Stance"), "opposed");
    await user.type(within(dialog).getByLabelText("Affected population"), "Quay workers");
    await user.type(within(dialog).getByLabelText("Incentives"), "Keep access to the pier.");
    await user.type(within(dialog).getByLabelText("What they know"), "The boat returned.");
    await user.keyboard("{Control>}{Enter}{/Control}");
    await waitFor(() => expect(dialog).not.toBeInTheDocument());

    const card = await screen.findByRole("listitem", {
      name: /Social response from Quay fishermen: They wait to see what happens\./,
    });
    expect(within(card).getByText("Opposed")).toBeInTheDocument();
    expect(within(card).getByText("Quay workers")).toBeInTheDocument();
    expect(within(card).getByText("Keep access to the pier.")).toBeInTheDocument();
    expect(within(card).getByText("The boat returned.")).toBeInTheDocument();
    await waitFor(() => expect(card).toHaveFocus());

    await user.click(within(card).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(within(card).getByText("Confirmed")).toBeInTheDocument());
    await waitFor(() => expect(card).toHaveFocus());
    await user.click(within(card).getByRole("button", { name: "Edit" }));
    dialog = screen.getByRole("dialog", { name: "Edit social response." });
    await waitFor(() => expect(within(dialog).getByLabelText("Responder label")).toHaveFocus());
    await user.clear(within(dialog).getByLabelText("Summary"));
    await user.type(within(dialog).getByLabelText("Summary"), "They oppose the closure.");
    await user.click(within(dialog).getByRole("button", { name: "Save response" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(await within(card).findByText("They oppose the closure.")).toBeInTheDocument();
    expect(within(card).getByText("Unreviewed")).toBeInTheDocument();
    await waitFor(() => expect(card).toHaveFocus());

    await user.click(within(card).getByRole("button", { name: "Attach" }));
    dialog = screen.getByRole("dialog", { name: "Attach evidence." });
    await user.click(await within(dialog).findByRole("button", { name: "Attach evidence" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(await within(card).findByText(/The tide went out at dawn/)).toBeInTheDocument();
    await user.click(
      within(card).getByRole("button", { name: "Remove evidence from The Salt Road" }),
    );
    await waitFor(() =>
      expect(within(card).queryByText(/The tide went out at dawn/)).not.toBeInTheDocument(),
    );

    await user.click(within(card).getByRole("button", { name: "Supersede" }));
    dialog = screen.getByRole("dialog", { name: "Supersede this social response?" });
    await user.click(within(dialog).getByRole("button", { name: "Supersede response" }));
    await waitFor(() => expect(within(card).getByText("Superseded")).toBeInTheDocument());
    expect(within(card).getByText("Superseded responses are read-only.")).toBeInTheDocument();
    expect(within(card).queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add response" }));
    dialog = screen.getByRole("dialog", { name: "Add a social response." });
    await user.type(within(dialog).getByLabelText("Responder label"), "Guild council");
    await user.type(within(dialog).getByLabelText("Summary"), "They welcome the news.");
    await user.click(within(dialog).getByRole("button", { name: "Add response" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    const second = await screen.findByRole("listitem", {
      name: /Social response from Guild council/,
    });
    await user.click(within(second).getByRole("button", { name: "Archive" }));
    dialog = screen.getByRole("dialog", { name: "Archive this social response?" });
    await user.click(within(dialog).getByRole("button", { name: "Archive response" }));
    await waitFor(() =>
      expect(within(section).queryByText("Guild council")).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(within(section).getByRole("button", { name: "Add response" })).toHaveFocus(),
    );
  });

  it("shows entity responses where the entity is responder or parent, and keeps archived history read-only", async () => {
    const structure = (await mockInvoke("get_narrative_structure")) as { defaultFrameId: string };
    const events = (await mockInvoke("list_events")) as NarrativeEvent[];
    const event = events.find((entry) => !entry.archivedAt)!;
    const workspace = (await mockInvoke("get_workspace")) as WorkspaceSnapshot;
    const guild = (await mockInvoke("create_entity", {
      input: { name: "Harbour Guild", kind: "organization", description: null },
    })) as EntitySummary;
    const town = (await mockInvoke("create_entity", {
      input: { name: "Quay Town", kind: "location", description: null },
    })) as EntitySummary;
    const input = {
      responseId: null,
      eventId: event.id,
      frameId: structure.defaultFrameId,
      timelineId: null,
      responderLabel: "Guild council",
      stance: "cautious" as const,
      summary: "They wait for the harbour master.",
      affectedPopulation: null,
      incentives: null,
      informationAccess: null,
      validFrom: null,
      validTo: null,
      certainty: "likely" as const,
    };
    await mockInvoke("save_social_response", {
      input: { ...input, responderEntityId: guild.id, parentEntityId: town.id },
    });
    await mockInvoke("save_social_response", {
      input: {
        ...input,
        responderEntityId: null,
        responderLabel: "Town crier",
        parentEntityId: guild.id,
      },
    });

    const first = render(
      <QueryClientProvider client={client()}>
        <SocialResponsesSection
          mode="entity"
          entity={guild}
          documents={workspace.documents}
          onOpenSource={() => undefined}
        />
      </QueryClientProvider>,
    );
    const section = screen.getByRole("region", { name: "Social responses" });
    expect(
      await within(section).findByRole("heading", { name: /Guild council/ }),
    ).toBeInTheDocument();
    expect(within(section).getByRole("heading", { name: /Town crier/ })).toBeInTheDocument();
    expect(within(section).getByRole("button", { name: "Add response" })).toBeInTheDocument();
    first.unmount();

    const archived = render(
      <QueryClientProvider client={client()}>
        <SocialResponsesSection
          mode="entity"
          entity={{ ...guild, status: "archived" }}
          documents={workspace.documents}
          onOpenSource={() => undefined}
        />
      </QueryClientProvider>,
    );
    expect(await screen.findByText(/stay readable but cannot be changed/)).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: /Guild council/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add response" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    archived.unmount();

    const lockedEvent = render(
      <QueryClientProvider client={client()}>
        <SocialResponsesSection
          mode="event"
          event={{ ...event, archivedAt: new Date().toISOString() } as NarrativeEvent}
          documents={workspace.documents}
          onOpenSource={() => undefined}
        />
      </QueryClientProvider>,
    );
    expect(await screen.findByText(/stay readable but cannot be changed/)).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: /Guild council/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add response" })).not.toBeInTheDocument();
    lockedEvent.unmount();
    expect(workspace.documents.length).toBeGreaterThan(0);
  }, 20000);
});
