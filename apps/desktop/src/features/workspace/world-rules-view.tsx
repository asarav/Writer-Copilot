import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import type {
  DocumentSummary,
  EntitySummary,
  FactReviewStatus,
  NarrativeEvent,
  NarrativeFrame,
  NarrativeTimeline,
  WorldRule,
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
import { WorldRuleCard } from "@/features/workspace/world-rule-card";
import {
  RuleExceptionDialog,
  RuleInterpretationDialog,
  WorldRuleDialog,
} from "@/features/workspace/world-rule-dialogs";

type StatusFilter = "all" | FactReviewStatus;
const FILTERS: StatusFilter[] = [
  "all",
  "unreviewed",
  "confirmed",
  "deferred",
  "rejected",
  "superseded",
];
export function WorldRulesView({
  documents,
  onOpenSource,
}: {
  documents: DocumentSummary[];
  onOpenSource: SourceOpenHandler;
}) {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [ruleDialog, setRuleDialog] = useState<{ rule?: WorldRule } | null>(null);
  const [exceptionDialog, setExceptionDialog] = useState<{
    rule: WorldRule;
    exception?: WorldRule["exceptions"][number];
  } | null>(null);
  const [interpretationDialog, setInterpretationDialog] = useState<{
    rule: WorldRule;
    interpretation?: WorldRule["interpretations"][number];
  } | null>(null);
  const [evidenceRule, setEvidenceRule] = useState<WorldRule | null>(null);
  const [archiveRule, setArchiveRule] = useState<WorldRule | null>(null);
  const [supersedeRule, setSupersedeRule] = useState<WorldRule | null>(null);
  const [archiveChild, setArchiveChild] = useState<{
    kind: "exception" | "interpretation";
    id: string;
    label: string;
  } | null>(null);

  const rulesQuery = useQuery({
    queryKey: queryKeys.worldRules,
    queryFn: () => command("list_world_rules"),
    staleTime: 0,
  });
  const entitiesQuery = useQuery({
    queryKey: queryKeys.entities("", null),
    queryFn: () => command("list_entities", { filter: { query: null, kind: null } }),
    staleTime: 0,
  });
  const structureQuery = useQuery({
    queryKey: queryKeys.narrativeStructure,
    queryFn: () => command("get_narrative_structure"),
    staleTime: 0,
  });
  const eventsQuery = useQuery({
    queryKey: queryKeys.events,
    queryFn: () => command("list_events"),
    staleTime: 0,
  });

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["world-rules"] });
    await queryClient.invalidateQueries({ queryKey: ["world-rule-suggestions"] });
  };

  const review = useMutation({
    mutationFn: ({ ruleId, status }: { ruleId: string; status: FactReviewStatus }) =>
      command("review_world_rule", { input: { ruleId, status, note: null } }),
    onSuccess: refresh,
    onError: (error) =>
      toast.error("Could not review the world rule.", { description: errorMessage(error) }),
  });
  const archive = useMutation({
    mutationFn: (ruleId: string) => command("archive_world_rule", { ruleId }),
    onSuccess: async () => {
      await refresh();
      setArchiveRule(null);
    },
    onError: (error) =>
      toast.error("Could not archive the world rule.", { description: errorMessage(error) }),
  });
  const archiveChildMutation = useMutation({
    mutationFn: (target: { kind: "exception" | "interpretation"; id: string }) =>
      target.kind === "exception"
        ? command("archive_world_rule_exception", { exceptionId: target.id })
        : command("archive_world_rule_interpretation", { interpretationId: target.id }),
    onSuccess: async () => {
      await refresh();
      setArchiveChild(null);
    },
    onError: (error) =>
      toast.error("Could not archive that record.", { description: errorMessage(error) }),
  });
  const removeEvidence = (ruleId: string, evidenceId: string) => {
    void command("unlink_world_rule_evidence", { ruleId, evidenceId })
      .then(refresh)
      .catch((error) =>
        toast.error("Could not remove the evidence.", { description: errorMessage(error) }),
      );
  };

  const rules = useMemo(() => rulesQuery.data ?? [], [rulesQuery.data]);
  const counts = useMemo(
    () => ({
      all: rules.length,
      unreviewed: rules.filter((rule) => rule.reviewStatus === "unreviewed").length,
      confirmed: rules.filter((rule) => rule.reviewStatus === "confirmed").length,
      deferred: rules.filter((rule) => rule.reviewStatus === "deferred").length,
      rejected: rules.filter((rule) => rule.reviewStatus === "rejected").length,
      superseded: rules.filter((rule) => rule.reviewStatus === "superseded").length,
    }),
    [rules],
  );
  const filtered = filter === "all" ? rules : rules.filter((rule) => rule.reviewStatus === filter);
  const frames: NarrativeFrame[] = structureQuery.data?.frames ?? [];
  const timelines: NarrativeTimeline[] = structureQuery.data?.timelines ?? [];
  const entities: EntitySummary[] = entitiesQuery.data ?? [];
  const events: NarrativeEvent[] = eventsQuery.data ?? [];

  return (
    <div
      role="tabpanel"
      id="project-panel-rules"
      aria-labelledby="project-tab-rules"
      className="p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          <h2 className="font-serif text-[1.6rem] leading-tight text-ink">World rules</h2>
          <p className="mt-1 text-sm leading-relaxed text-ink-soft">
            Record the laws, customs, and constraints of your world yourself. Rules are local,
            reviewed records; they never simulate the world or change other records.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => setRuleDialog({})}>
          <Plus className="h-3 w-3" aria-hidden="true" />
          Add rule
        </Button>
      </div>

      {rulesQuery.isPending ? (
        <div className="mt-5 flex items-center gap-2 text-sm text-ink-soft">
          <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
          Reading world rules…
        </div>
      ) : rulesQuery.isError ? (
        <p className="mt-5 text-sm text-vermilion" role="alert">
          {errorMessage(rulesQuery.error)}
        </p>
      ) : rules.length === 0 ? (
        <p className="mt-5 border border-dashed border-rule px-4 py-8 text-center text-sm text-ink-soft">
          No world rules recorded yet. Add a rule to describe what normally holds in this world.
        </p>
      ) : (
        <>
          <div
            className="sticky top-0 z-10 -mx-1 mt-4 flex flex-wrap items-center gap-1.5 border-b border-rule/60 bg-paper-raised px-1 py-2"
            role="group"
            aria-label="Filter world rules by status"
          >
            {FILTERS.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
                className={cn(
                  "border px-2 py-1 font-mono text-micro uppercase tracking-[0.1em] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion",
                  filter === value
                    ? "border-ink bg-ink text-paper"
                    : "border-rule text-ink-soft hover:border-rule-strong hover:text-ink",
                )}
              >
                {value === "all" ? "All" : REVIEW_LABELS[value]} · {formatNumber(counts[value])}
              </button>
            ))}
          </div>
          {filtered.length === 0 ? (
            <div className="mt-4 border border-dashed border-rule px-4 py-8 text-center">
              <p className="font-serif text-lg text-ink">No rules match this filter.</p>
              <Button size="sm" variant="outline" className="mt-3" onClick={() => setFilter("all")}>
                Show all statuses
              </Button>
            </div>
          ) : (
            <ul className="mt-4 space-y-4">
              {filtered.map((rule) => (
                <WorldRuleCard
                  key={rule.id}
                  rule={rule}
                  onEdit={() => setRuleDialog({ rule })}
                  onReview={(status) => review.mutate({ ruleId: rule.id, status })}
                  onSupersede={() => setSupersedeRule(rule)}
                  onArchive={() => setArchiveRule(rule)}
                  onAddException={() => setExceptionDialog({ rule })}
                  onEditException={(exception) => setExceptionDialog({ rule, exception })}
                  onArchiveException={(exception) =>
                    setArchiveChild({
                      kind: "exception",
                      id: exception.id,
                      label: "this exception",
                    })
                  }
                  onAddInterpretation={() => setInterpretationDialog({ rule })}
                  onEditInterpretation={(interpretation) =>
                    setInterpretationDialog({ rule, interpretation })
                  }
                  onArchiveInterpretation={(interpretation) =>
                    setArchiveChild({
                      kind: "interpretation",
                      id: interpretation.id,
                      label: interpretation.label,
                    })
                  }
                  onAttachEvidence={() => setEvidenceRule(rule)}
                  onRemoveEvidence={(evidenceId) => removeEvidence(rule.id, evidenceId)}
                  onOpenSource={onOpenSource}
                  busy={review.isPending}
                />
              ))}
            </ul>
          )}
        </>
      )}

      {ruleDialog ? (
        <WorldRuleDialog
          key={ruleDialog.rule?.id ?? "new-rule"}
          rule={ruleDialog.rule}
          entities={entities}
          frames={frames}
          timelines={timelines}
          ready={!entitiesQuery.isPending && !structureQuery.isPending && !structureQuery.isError}
          onClose={() => setRuleDialog(null)}
          onSaved={async () => {
            await refresh();
            setRuleDialog(null);
          }}
        />
      ) : null}
      {exceptionDialog ? (
        <RuleExceptionDialog
          key={exceptionDialog.exception?.id ?? `new-exception-${exceptionDialog.rule.id}`}
          rule={exceptionDialog.rule}
          exception={exceptionDialog.exception}
          entities={entities}
          events={events}
          ready={!entitiesQuery.isPending && !eventsQuery.isPending}
          onClose={() => setExceptionDialog(null)}
          onSaved={async () => {
            await refresh();
            setExceptionDialog(null);
          }}
        />
      ) : null}
      {interpretationDialog ? (
        <RuleInterpretationDialog
          key={
            interpretationDialog.interpretation?.id ??
            `new-interpretation-${interpretationDialog.rule.id}`
          }
          rule={interpretationDialog.rule}
          interpretation={interpretationDialog.interpretation}
          entities={entities}
          ready={!entitiesQuery.isPending}
          onClose={() => setInterpretationDialog(null)}
          onSaved={async () => {
            await refresh();
            setInterpretationDialog(null);
          }}
        />
      ) : null}
      {evidenceRule ? (
        <EvidenceDialog
          key={`rule-evidence-${evidenceRule.id}`}
          open
          onOpenChange={(next) => !next && setEvidenceRule(null)}
          subjectLabel="world rule"
          documents={documents}
          onLink={(input) =>
            command("link_world_rule_evidence", {
              input: { ruleId: evidenceRule.id, ...input },
            })
          }
          onSaved={async () => {
            await refresh();
            setEvidenceRule(null);
          }}
        />
      ) : null}
      <ConfirmDialog
        open={Boolean(archiveRule)}
        onOpenChange={(next) => !next && setArchiveRule(null)}
        title="Archive this world rule?"
        description="The rule and its exceptions and interpretations leave the active list. Existing world changes and suggestions are not modified."
        actionLabel="Archive rule"
        busy={archive.isPending}
        onConfirm={() => archiveRule && archive.mutate(archiveRule.id)}
      />
      <ConfirmDialog
        open={Boolean(supersedeRule)}
        onOpenChange={(next) => !next && setSupersedeRule(null)}
        title="Supersede this world rule?"
        description="Superseded rules are kept as history and cannot be edited, reviewed, or given new exceptions, interpretations, or evidence."
        actionLabel="Supersede rule"
        busy={review.isPending}
        onConfirm={() => {
          if (!supersedeRule) return;
          review.mutate(
            { ruleId: supersedeRule.id, status: "superseded" },
            { onSuccess: () => setSupersedeRule(null) },
          );
        }}
      />
      <ConfirmDialog
        open={Boolean(archiveChild)}
        onOpenChange={(next) => !next && setArchiveChild(null)}
        title={`Archive ${archiveChild?.kind === "exception" ? "this exception" : "this interpretation"}?`}
        description="The entry leaves the rule and the rule returns to Unreviewed so you can review it again."
        actionLabel="Archive entry"
        busy={archiveChildMutation.isPending}
        onConfirm={() => {
          if (!archiveChild) return;
          archiveChildMutation.mutate({ kind: archiveChild.kind, id: archiveChild.id });
        }}
      />
    </div>
  );
}
