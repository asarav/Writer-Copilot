import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import type {
  DocumentSummary,
  FactReviewStatus,
  MeaningRecord,
  MeaningRecordKind,
} from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { EvidenceDialog } from "@/features/workspace/entity-dialogs";
import { REVIEW_LABELS } from "@/features/workspace/entity-model";
import { ConfirmDialog } from "@/features/workspace/scene-event-shared";
import type { SourceOpenHandler } from "@/features/workspace/source-target";
import { MeaningCard } from "@/features/workspace/meaning-card";
import { MeaningDialog } from "@/features/workspace/meaning-dialog";
import { MEANING_KINDS, MEANING_KIND_LABELS } from "@/features/workspace/meaning-model";

type KindFilter = "all" | MeaningRecordKind;
type StatusFilter = "all" | FactReviewStatus;
const STATUSES: FactReviewStatus[] = [
  "unreviewed",
  "confirmed",
  "deferred",
  "rejected",
  "superseded",
];

const chipClass = (active: boolean) =>
  cn(
    "border px-2 py-1 font-mono text-micro uppercase tracking-[0.1em] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion",
    active
      ? "border-ink bg-ink text-paper"
      : "border-rule text-ink-soft hover:border-rule-strong hover:text-ink",
  );

export function MeaningView({
  documents,
  onOpenSource,
}: {
  documents: DocumentSummary[];
  onOpenSource: SourceOpenHandler;
}) {
  const queryClient = useQueryClient();
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [dialog, setDialog] = useState<{ record?: MeaningRecord } | null>(null);
  const [supersedeTarget, setSupersedeTarget] = useState<MeaningRecord | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<MeaningRecord | null>(null);
  const [evidenceTarget, setEvidenceTarget] = useState<MeaningRecord | null>(null);

  const recordsQuery = useQuery({
    queryKey: queryKeys.meaningRecords,
    queryFn: () => command("list_meaning_records"),
    staleTime: 0,
  });
  const records = useMemo(() => recordsQuery.data ?? [], [recordsQuery.data]);

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.meaningRecords });
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.canonReviewSummary }),
      queryClient.invalidateQueries({ queryKey: ["canon-review-items"] }),
    ]);
  };

  const review = useMutation({
    mutationFn: (input: { meaningRecordId: string; status: FactReviewStatus }) =>
      command("review_meaning_record", { input: { ...input, note: null } }),
    onSuccess: refresh,
    onError: (error) =>
      toast.error("Could not change the meaning review.", { description: errorMessage(error) }),
  });
  const archive = useMutation({
    mutationFn: (meaningRecordId: string) => command("archive_meaning_record", { meaningRecordId }),
    onSuccess: async () => {
      setArchiveTarget(null);
      await refresh();
    },
    onError: (error) =>
      toast.error("Could not archive the meaning record.", { description: errorMessage(error) }),
  });

  const kindCounts = useMemo(() => {
    const counts: Record<KindFilter, number> = {
      all: records.length,
      theme: 0,
      motif: 0,
      thematicStatement: 0,
      tonalIntent: 0,
      emotionalBeat: 0,
    };
    for (const record of records) counts[record.kind] += 1;
    return counts;
  }, [records]);
  const statusCounts = useMemo(() => {
    const counts: Record<StatusFilter, number> = {
      all: records.length,
      unreviewed: 0,
      confirmed: 0,
      deferred: 0,
      rejected: 0,
      superseded: 0,
    };
    for (const record of records) counts[record.reviewStatus] += 1;
    return counts;
  }, [records]);
  const filtered = records.filter(
    (record) =>
      (kindFilter === "all" || record.kind === kindFilter) &&
      (statusFilter === "all" || record.reviewStatus === statusFilter),
  );
  const filtersActive = kindFilter !== "all" || statusFilter !== "all";

  const removeEvidence = (record: MeaningRecord, evidenceId: string) => {
    void command("unlink_meaning_record_evidence", {
      meaningRecordId: record.id,
      evidenceId,
    })
      .then(refresh)
      .catch((error) =>
        toast.error("Could not remove the evidence.", {
          description: errorMessage(error),
        }),
      );
  };

  return (
    <div
      role="tabpanel"
      id="project-panel-meaning"
      aria-labelledby="project-tab-meaning"
      className="p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          <h2 className="font-serif text-[1.6rem] leading-tight text-ink">Themes &amp; tone</h2>
          <p className="mt-1 text-sm leading-relaxed text-ink-soft">
            Record themes, motifs, thematic statements, tonal intent, and emotional beats yourself.
            Meaning records are local, reviewed notes; they never interpret prose or change other
            records.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => setDialog({})}>
          <Plus className="h-3 w-3" aria-hidden="true" />
          Add meaning
        </Button>
      </div>

      {recordsQuery.isPending ? (
        <div className="mt-5 flex items-center gap-2 text-sm text-ink-soft">
          <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
          Reading meaning records…
        </div>
      ) : recordsQuery.isError ? (
        <p className="mt-5 text-sm text-vermilion" role="alert">
          {errorMessage(recordsQuery.error)}
        </p>
      ) : records.length === 0 ? (
        <p className="mt-5 border border-dashed border-rule px-4 py-8 text-center text-sm text-ink-soft">
          No meaning records yet. Add a theme, motif, or thematic statement to describe what the
          story means.
        </p>
      ) : (
        <>
          <div className="-mx-1 mt-4 space-y-2 border-b border-rule/60 px-1 py-2">
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Filter meaning records by kind"
            >
              <button
                type="button"
                aria-pressed={kindFilter === "all"}
                onClick={() => setKindFilter("all")}
                className={chipClass(kindFilter === "all")}
              >
                All kinds · {formatNumber(kindCounts.all)}
              </button>
              {MEANING_KINDS.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={kindFilter === value}
                  onClick={() => setKindFilter(value)}
                  className={chipClass(kindFilter === value)}
                >
                  {MEANING_KIND_LABELS[value]} · {formatNumber(kindCounts[value])}
                </button>
              ))}
            </div>
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Filter meaning records by review status"
            >
              <button
                type="button"
                aria-pressed={statusFilter === "all"}
                onClick={() => setStatusFilter("all")}
                className={chipClass(statusFilter === "all")}
              >
                All statuses · {formatNumber(statusCounts.all)}
              </button>
              {STATUSES.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={statusFilter === value}
                  onClick={() => setStatusFilter(value)}
                  className={chipClass(statusFilter === value)}
                >
                  {REVIEW_LABELS[value]} · {formatNumber(statusCounts[value])}
                </button>
              ))}
            </div>
          </div>
          {filtered.length === 0 ? (
            <div className="mt-4 border border-dashed border-rule px-4 py-8 text-center">
              <p className="font-serif text-lg text-ink">No meaning records match these filters.</p>
              <Button
                size="sm"
                variant="outline"
                className="mt-3"
                onClick={() => {
                  setKindFilter("all");
                  setStatusFilter("all");
                }}
              >
                Reset filters
              </Button>
            </div>
          ) : (
            <ul className="mt-4 space-y-4">
              {filtered.map((record) => (
                <MeaningCard
                  key={record.id}
                  record={record}
                  busy={review.isPending}
                  onEdit={() => setDialog({ record })}
                  onReview={(status) => review.mutate({ meaningRecordId: record.id, status })}
                  onSupersede={() => setSupersedeTarget(record)}
                  onArchive={() => setArchiveTarget(record)}
                  onAttachEvidence={() => setEvidenceTarget(record)}
                  onRemoveEvidence={(evidenceId) => removeEvidence(record, evidenceId)}
                  onOpenSource={onOpenSource}
                />
              ))}
            </ul>
          )}
          {filtersActive && filtered.length > 0 ? (
            <Button
              size="sm"
              variant="quiet"
              className="mt-3"
              onClick={() => {
                setKindFilter("all");
                setStatusFilter("all");
              }}
            >
              Reset filters
            </Button>
          ) : null}
        </>
      )}

      {dialog ? (
        <MeaningDialog
          key={dialog.record?.id ?? "new-meaning"}
          documents={documents}
          record={dialog.record}
          onClose={() => setDialog(null)}
          onSaved={async () => {
            await refresh();
            setDialog(null);
          }}
        />
      ) : null}

      {evidenceTarget ? (
        <EvidenceDialog
          key={`meaning-evidence-${evidenceTarget.id}`}
          open
          onOpenChange={(next) => !next && setEvidenceTarget(null)}
          subjectLabel="meaning record"
          documents={documents}
          onLink={(input) =>
            command("link_meaning_record_evidence", {
              input: { meaningRecordId: evidenceTarget.id, ...input },
            })
          }
          onSaved={async () => {
            await refresh();
            setEvidenceTarget(null);
          }}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(supersedeTarget)}
        onOpenChange={(next) => !next && setSupersedeTarget(null)}
        title="Supersede this meaning record?"
        description="Superseded is terminal. The record stays as history and cannot be edited, reviewed, or given new evidence."
        actionLabel="Supersede"
        busy={review.isPending}
        onConfirm={() => {
          if (!supersedeTarget) return;
          const target = supersedeTarget;
          setSupersedeTarget(null);
          review.mutate({ meaningRecordId: target.id, status: "superseded" });
        }}
      />
      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onOpenChange={(next) => !next && setArchiveTarget(null)}
        title="Archive this meaning record?"
        description="Archived records leave the active list and cannot be changed. The record stays in project history."
        actionLabel="Archive"
        busy={archive.isPending}
        onConfirm={() => {
          if (archiveTarget) archive.mutate(archiveTarget.id);
        }}
      />
    </div>
  );
}
