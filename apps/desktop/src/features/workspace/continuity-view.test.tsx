import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { DocumentSummary } from "@writer-copilot/contracts";
import { mockInvoke } from "@/lib/mock/mock-backend";
import { ContinuityView } from "@/features/workspace/continuity-view";

function renderView(onOpenSource = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <ContinuityView onOpenSource={onOpenSource} />
    </QueryClientProvider>,
  );
  return { onOpenSource };
}

function cardWithText(text: string): HTMLElement {
  const card = screen
    .getAllByRole("article")
    .find((element) => element.textContent?.includes(text));
  if (!card) throw new Error(`No finding card contains "${text}".`);
  return card;
}

async function seedContinuity() {
  const workspace = (await mockInvoke("get_workspace")) as {
    documents: DocumentSummary[];
  };
  const structure = (await mockInvoke("get_narrative_structure")) as {
    defaultFrameId: string;
  };
  const document = workspace.documents[0]!;
  const revisions = (await mockInvoke("list_revisions", {
    documentId: document.id,
  })) as Array<{ id: string }>;
  const revisionId = revisions[0]!.id;
  const mara = (await mockInvoke("create_entity", {
    input: { name: "Mara", kind: "character", description: null },
  })) as { id: string };
  const harbour = (await mockInvoke("create_entity", {
    input: { name: "Harbour", kind: "location", description: null },
  })) as { id: string };
  const cliff = (await mockInvoke("create_entity", {
    input: { name: "Cliff", kind: "location", description: null },
  })) as { id: string };

  const firstFact = (await mockInvoke("create_fact", {
    input: {
      subjectEntityId: mara.id,
      predicate: "title",
      objectEntityId: null,
      objectValue: "Harbour Queen",
      valueType: "text",
      frame: "objective",
      timeline: null,
      validFrom: "2024-01-01",
      validTo: "2024-06-30",
      temporalNote: null,
      confidence: null,
    },
  })) as { id: string };
  const secondFact = (await mockInvoke("create_fact", {
    input: {
      subjectEntityId: mara.id,
      predicate: "title",
      objectEntityId: null,
      objectValue: "Cliff Keeper",
      valueType: "text",
      frame: "objective",
      timeline: null,
      validFrom: "2024-06-01",
      validTo: "2024-12-31",
      temporalNote: null,
      confidence: null,
    },
  })) as { id: string };
  for (const fact of [firstFact, secondFact]) {
    await mockInvoke("review_fact", {
      input: { factId: fact.id, status: "confirmed", note: null },
    });
  }
  for (const blockIndex of [0, 1, 2]) {
    await mockInvoke("link_fact_evidence", {
      input: {
        factId: firstFact.id,
        documentId: document.id,
        revisionId,
        blockIndex,
        charStart: null,
        charEnd: null,
      },
    });
  }
  await mockInvoke("link_fact_evidence", {
    input: {
      factId: secondFact.id,
      documentId: document.id,
      revisionId,
      blockIndex: 1,
      charStart: null,
      charEnd: null,
    },
  });

  const order = { storyOrder: null, revealOrder: null, manuscriptOrder: null };
  for (const entry of [
    {
      title: "Market day",
      locationEntityId: harbour.id,
      validFrom: "2024-03-01",
      validTo: "2024-03-10",
    },
    {
      title: "Tide watch",
      locationEntityId: cliff.id,
      validFrom: "2024-03-05",
      validTo: "2024-03-20",
    },
  ]) {
    const event = (await mockInvoke("create_event", {
      input: {
        ...entry,
        summary: null,
        frameId: structure.defaultFrameId,
        timelineId: null,
        timeLabel: null,
        order,
      },
    })) as { id: string };
    await mockInvoke("link_event_participant", {
      input: { eventId: event.id, entityId: mara.id },
    });
    await mockInvoke("review_event", {
      input: { eventId: event.id, status: "confirmed", note: null },
    });
  }
  return { document, revisionId };
}

beforeEach(async () => {
  localStorage.clear();
  await mockInvoke("open_project", {
    path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
  });
});

describe("ContinuityView", () => {
  it("scans, filters with independent counts, reviews findings, and survives rescans", async () => {
    const user = userEvent.setup();
    await seedContinuity();
    const { onOpenSource } = renderView();

    expect(await screen.findByText("No findings in this view.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Scan continuity" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Scan complete: 2 new, 0 updated, 0 removed. 2 open findings.",
    );
    await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(2));
    expect(screen.getByRole("button", { name: "Open · 2" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Likely · 2" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirmed · 0" })).toBeInTheDocument();

    const factCard = cardWithText("Harbour Queen");
    await user.click(within(factCard).getByRole("button", { name: "Show 1 more passages" }));
    expect(
      within(factCard).getByRole("button", { name: "Show fewer passages" }),
    ).toBeInTheDocument();

    const sides = within(factCard).getAllByRole("region");
    const queenSide = sides.find((side) => side.textContent?.includes("Harbour Queen"))!;
    const keeperSide = sides.find((side) => side.textContent?.includes("Cliff Keeper"))!;
    expect(within(queenSide).getAllByRole("button", { name: "Open source" })).toHaveLength(3);
    expect(within(keeperSide).getAllByRole("button", { name: "Open source" })).toHaveLength(1);
    await user.click(within(queenSide).getAllByRole("button", { name: "Open source" })[0]!);
    expect(onOpenSource).toHaveBeenLastCalledWith(
      expect.objectContaining({
        documentId: expect.any(String),
        revisionId: expect.any(String),
      }),
    );
    await user.click(within(keeperSide).getByRole("button", { name: "Open source" }));
    expect(onOpenSource).toHaveBeenLastCalledWith(
      expect.objectContaining({
        blockIndex: 1,
        revisionId: expect.any(String),
        excerpt: expect.stringMatching(/^Mara found the boat/),
      }),
    );
    await user.click(within(factCard).getByRole("button", { name: "Show fewer passages" }));
    expect(within(factCard).getAllByRole("button", { name: "Open source" })).toHaveLength(3);

    await user.click(screen.getByRole("button", { name: "Participant double booking" }));
    await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(1));
    expect(screen.getByRole("button", { name: "Open · 1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Likely · 1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirmed · 0" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Confirmed · 0" }));
    expect(await screen.findByText("No findings in this view.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open · 1" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "All rules" }));
    await user.click(screen.getByRole("button", { name: "Open · 2" }));
    await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(2));

    const reopenedFactCard = cardWithText("Harbour Queen");
    await user.click(within(reopenedFactCard).getByRole("button", { name: "Review finding" }));
    const review = await screen.findByRole("dialog", { name: "Review this finding" });
    expect(within(review).getAllByText(/Harbour Queen/).length).toBeGreaterThan(0);
    await user.type(within(review).getByLabelText(/Review note/), "Both titles cannot hold.");
    await user.click(within(review).getByRole("button", { name: "Confirm finding" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Confirmed · 1" })).toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: "Open · 1" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Confirmed · 1" }));
    const confirmedCard = await screen.findByRole("article");
    await user.click(within(confirmedCard).getByRole("button", { name: "View decision" }));
    const decision = await screen.findByRole("dialog", { name: "Review this finding" });
    expect(within(decision).getByText(/Note: Both titles cannot hold\./)).toBeInTheDocument();
    expect(
      within(decision).queryByRole("button", { name: "Confirm finding" }),
    ).not.toBeInTheDocument();
    await user.click(within(decision).getByRole("button", { name: "Close" }));

    await user.click(screen.getByRole("button", { name: "Open · 1" }));
    const eventCard = await screen.findByRole("article");
    await user.click(within(eventCard).getByRole("button", { name: "Review finding" }));
    const dismissDialog = await screen.findByRole("dialog", { name: "Review this finding" });
    await user.type(
      within(dismissDialog).getByLabelText(/Review note/),
      "Same person, two places.",
    );
    await user.click(within(dismissDialog).getByRole("button", { name: "Dismiss finding" }));
    expect(within(dismissDialog).getByRole("alert")).toHaveTextContent(
      "Dismissal is final and survives rescans.",
    );
    await user.click(within(dismissDialog).getByRole("button", { name: "Keep finding" }));
    expect(within(dismissDialog).queryByRole("alert")).not.toBeInTheDocument();
    await user.click(within(dismissDialog).getByRole("button", { name: "Dismiss finding" }));
    await user.click(within(dismissDialog).getByRole("button", { name: "Dismiss permanently" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Dismissed · 1" })).toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: "Open · 0" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Dismissed · 1" }));
    const dismissedCard = await screen.findByRole("article");
    expect(within(dismissedCard).getByText("Dismissed", { exact: true })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Scan continuity" }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Scan complete: 0 new, 0 updated, 0 removed. 0 open findings.",
    );
    expect(screen.getByRole("button", { name: "Dismissed · 1" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open · 1" })).not.toBeInTheDocument();
  });

  it("disables source jumps for stale passages after the chapter changes", async () => {
    const user = userEvent.setup();
    const { document, revisionId } = await seedContinuity();
    const { onOpenSource } = renderView();

    await user.click(await screen.findByRole("button", { name: "Scan continuity" }));
    const factCard = await waitFor(() => cardWithText("Harbour Queen"));
    expect(within(factCard).queryByText(/Stale source\./)).not.toBeInTheDocument();

    await mockInvoke("commit_revision", {
      input: {
        documentId: document.id,
        contentJson: JSON.stringify({
          type: "doc",
          content: [
            { type: "paragraph", content: [{ type: "text", text: "The harbour moved." }] },
            { type: "paragraph", content: [{ type: "text", text: "The map lied." }] },
            { type: "paragraph", content: [{ type: "text", text: "Mara waited." }] },
          ],
        }),
        baseRevisionId: revisionId,
        reason: "manual",
      },
    });
    await user.click(screen.getByRole("button", { name: "Scan continuity" }));

    const staleCard = await waitFor(() => cardWithText("Harbour Queen"));
    expect(within(staleCard).getAllByText(/Stale source\./).length).toBeGreaterThan(0);
    const jumpButtons = within(staleCard).getAllByRole("button", { name: "Open source" });
    expect(jumpButtons.length).toBeGreaterThan(0);
    for (const button of jumpButtons) expect(button).toBeDisabled();
    await user.click(jumpButtons[0]!);
    expect(onOpenSource).not.toHaveBeenCalled();
  });

  it("dismisses selected continuity findings in a batch and reports per-item results", async () => {
    const user = userEvent.setup();
    await seedContinuity();
    renderView();

    await user.click(await screen.findByRole("button", { name: "Scan continuity" }));
    await waitFor(() => expect(screen.getAllByRole("article").length).toBeGreaterThan(0));
    await user.click(screen.getByRole("button", { name: "Select all shown" }));
    expect(await screen.findByText(/\d+ selected/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Dismiss selected" }));
    const confirm = await screen.findByRole("dialog", { name: "Dismiss selected findings" });
    await user.type(within(confirm).getByLabelText(/Optional note/i), "Batch continuity dismiss");
    await user.click(within(confirm).getByRole("button", { name: "Dismiss selected" }));
    const results = await screen.findByRole("dialog", { name: "Batch results" });
    expect(within(results).getByRole("status")).toHaveTextContent(
      /[1-9]\d* updated · 0 skipped · 0 failed/,
    );
    expect(within(results).getAllByText("Conflicting title for Mara").length).toBeGreaterThan(0);
    await user.click(within(results).getByRole("button", { name: "Close" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Open · 0" })).toBeInTheDocument(),
    );
  });
});
