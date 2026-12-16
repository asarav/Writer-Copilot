import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type {
  CanonReviewNavigation,
  DocumentSummary,
  MeaningRecord,
  SaveMeaningRecordInput,
} from "@writer-copilot/contracts";
import { mockInvoke } from "@/lib/mock/mock-backend";
import { ReviewQueueView } from "@/features/workspace/review-queue-view";

beforeEach(async () => {
  localStorage.clear();
  await mockInvoke("open_project", {
    path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
  });
});

describe("Canon overview", () => {
  it("shows read-only counts and items, filters, and opens a record surface or source", async () => {
    const user = userEvent.setup();
    const workspace = (await mockInvoke("get_workspace")) as { documents: DocumentSummary[] };
    const document = workspace.documents[0]!;
    const structure = (await mockInvoke("get_narrative_structure")) as { defaultFrameId: string };
    const revisions = (await mockInvoke("list_revisions", {
      documentId: document.id,
    })) as Array<{ id: string }>;
    const makeMeaning = async (title: string) =>
      (await mockInvoke("save_meaning_record", {
        input: {
          meaningRecordId: null,
          kind: "theme",
          title,
          statement: "Return changes what home means.",
          labels: [],
          frameId: structure.defaultFrameId,
          timelineId: null,
          validFrom: null,
          validTo: null,
          certainty: "likely",
          targets: [],
        } satisfies SaveMeaningRecordInput,
      })) as MeaningRecord;
    const unreviewed = await makeMeaning("Homecoming");
    const deferred = await makeMeaning("Deferred exile");
    await mockInvoke("review_meaning_record", {
      input: { meaningRecordId: deferred.id, status: "deferred", note: null },
    });
    await mockInvoke("link_meaning_record_evidence", {
      input: {
        meaningRecordId: unreviewed.id,
        documentId: document.id,
        revisionId: revisions[0]!.id,
        blockIndex: 0,
        charStart: null,
        charEnd: null,
      },
    });
    const before = JSON.stringify(await mockInvoke("list_meaning_records"));

    const onOpenSource = vi.fn();
    const onCanonSource = vi.fn();
    const onCanonNavigate = vi.fn<(navigation: CanonReviewNavigation) => void>();
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <ReviewQueueView
          projectId="canon-test-project"
          documents={workspace.documents}
          onOpenSource={onOpenSource}
          onCanonSource={onCanonSource}
          onCanonNavigate={onCanonNavigate}
        />
      </QueryClientProvider>,
    );

    await user.click(await screen.findByRole("button", { name: "Canon overview" }));
    expect(await screen.findByRole("heading", { name: "Canon overview" })).toBeInTheDocument();
    const issueFilters = await screen.findByRole("group", {
      name: "Filter canon items by issue",
    });
    await waitFor(() =>
      expect(
        within(issueFilters).getByRole("button", { name: /^Unreviewed · [1-9]/ }),
      ).toBeInTheDocument(),
    );
    expect(
      within(issueFilters).getByRole("button", { name: /^Deferred · 1$/ }),
    ).toBeInTheDocument();
    expect(
      within(issueFilters).getByRole("button", { name: /^All issues · [1-9]/ }),
    ).toHaveAttribute("aria-pressed", "true");

    const homeCard = screen.getByRole("listitem", { name: "Canon item: Homecoming" });
    expect(within(homeCard).getByText(/unreviewed/i)).toBeInTheDocument();
    expect(within(homeCard).getByText(/1 source passage attached/)).toBeInTheDocument();
    const deferredCard = screen.getByRole("listitem", { name: "Canon item: Deferred exile" });
    expect(within(deferredCard).getByText("Deferred")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Meaning records" })).toBeInTheDocument();

    await user.click(within(homeCard).getByRole("button", { name: "Open Themes & tone" }));
    expect(onCanonNavigate).toHaveBeenCalledWith(
      expect.objectContaining({ surface: "project_meaning" }),
    );
    await user.click(within(homeCard).getByRole("button", { name: "Open source" }));
    expect(onCanonSource).toHaveBeenCalledWith(
      expect.objectContaining({
        documentId: document.id,
        blockIndex: 0,
        revisionId: revisions[0]!.id,
      }),
    );

    await user.click(within(issueFilters).getByRole("button", { name: /^Deferred · 1$/ }));
    expect(
      await screen.findByRole("listitem", { name: "Canon item: Deferred exile" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("listitem", { name: "Canon item: Homecoming" }),
    ).not.toBeInTheDocument();

    const category = screen.getByLabelText("Category");
    await user.selectOptions(category, "continuity");
    expect(await screen.findByText("No canon items match these filters.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(
      await screen.findByRole("listitem", { name: "Canon item: Homecoming" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Category")).toHaveValue("all");

    await user.click(screen.getByRole("button", { name: "Review queue" }));
    expect(await screen.findByRole("heading", { name: "Review queue" })).toBeInTheDocument();
    expect(JSON.stringify(await mockInvoke("list_meaning_records"))).toBe(before);
  });
});
