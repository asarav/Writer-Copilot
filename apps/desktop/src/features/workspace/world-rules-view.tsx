import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Check, Clock3, Loader2, Pencil, Plus, Sparkles, XCircle } from "lucide-react";
import { toast } from "sonner";
import type {
  DocumentSummary,
  EntitySummary,
  FactReviewStatus,
  NarrativeEvent,
  NarrativeFrame,
  NarrativeTimeline,
  WorldRule,
  WorldRuleCertainty,
  WorldRuleKind,
  WorldRuleScope,
} from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EvidenceDialog } from "@/features/workspace/entity-dialogs";
import { EvidenceCard } from "@/features/workspace/evidence-card";
import { REVIEW_LABELS } from "@/features/workspace/entity-model";
import { ConfirmDialog, StatusBadge } from "@/features/workspace/scene-event-shared";
import type { SourceOpenHandler } from "@/features/workspace/source-target";
import {
  WORLD_RULE_CERTAINTIES,
  WORLD_RULE_CERTAINTY_LABELS,
  WORLD_RULE_KINDS,
  WORLD_RULE_KIND_LABELS,
  WORLD_RULE_SCOPES,
  WORLD_RULE_SCOPE_LABELS,
} from "@/features/workspace/world-rules-model";

type StatusFilter = "all" | FactReviewStatus;
const FILTERS: StatusFilter[] = [
  "all",
  "unreviewed",
  "confirmed",
  "deferred",
  "rejected",
  "superseded",
];
const fieldClass =
  "mt-1 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink disabled:opacity-60";

function modEnter(event: KeyboardEvent<HTMLFormElement>) {
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    event.currentTarget.requestSubmit();
  }
}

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
            className="mt-4 flex flex-wrap items-center gap-1.5"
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
                <RuleCard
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

function RuleCard({
  rule,
  onEdit,
  onReview,
  onSupersede,
  onArchive,
  onAddException,
  onEditException,
  onArchiveException,
  onAddInterpretation,
  onEditInterpretation,
  onArchiveInterpretation,
  onAttachEvidence,
  onRemoveEvidence,
  onOpenSource,
  busy,
}: {
  rule: WorldRule;
  onEdit: () => void;
  onReview: (status: FactReviewStatus) => void;
  onSupersede: () => void;
  onArchive: () => void;
  onAddException: () => void;
  onEditException: (exception: WorldRule["exceptions"][number]) => void;
  onArchiveException: (exception: WorldRule["exceptions"][number]) => void;
  onAddInterpretation: () => void;
  onEditInterpretation: (interpretation: WorldRule["interpretations"][number]) => void;
  onArchiveInterpretation: (interpretation: WorldRule["interpretations"][number]) => void;
  onAttachEvidence: () => void;
  onRemoveEvidence: (evidenceId: string) => void;
  onOpenSource: SourceOpenHandler;
  busy: boolean;
}) {
  const terminal = rule.reviewStatus === "superseded";
  const locked = terminal || Boolean(rule.archivedAt);
  const meta = [
    `Frame · ${rule.frameLabel}`,
    rule.timelineLabel ? `Timeline · ${rule.timelineLabel}` : null,
    rule.validFrom || rule.validTo
      ? `Valid · ${rule.validFrom ?? "…"}${rule.validTo ? ` to ${rule.validTo}` : ""}`
      : null,
    `Author-entered · ${formatNumber(rule.exceptions.length)} exception${rule.exceptions.length === 1 ? "" : "s"}`,
  ].filter((entry): entry is string => Boolean(entry));
  return (
    <li
      aria-label={`World rule: ${rule.title}`}
      className="border border-rule bg-paper-raised/40 p-4"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="border border-rule-strong px-2 py-0.5 font-sans text-meta text-ink">
          {WORLD_RULE_KIND_LABELS[rule.kind]}
        </span>
        <span className="border border-rule px-2 py-0.5 font-sans text-meta text-ink-soft">
          {rule.scope === "entity"
            ? `Scope · ${rule.scopeEntityName ?? "Entity"}`
            : rule.scope === "custom"
              ? `Scope · ${rule.scopeCustomText}`
              : "Scope · Global"}
        </span>
        <span className="border border-rule px-2 py-0.5 font-sans text-meta text-ink-soft">
          {WORLD_RULE_CERTAINTY_LABELS[rule.certainty]}
        </span>
        <StatusBadge status={rule.reviewStatus} />
      </div>
      <h3 className="mt-3 font-serif text-[1.25rem] leading-tight text-ink">{rule.title}</h3>
      <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-ink-soft">
        {rule.statement}
      </p>
      <div className="mt-2 flex flex-wrap gap-x-2 gap-y-1 text-meta text-ink-faint">
        {meta.map((entry, index) => (
          <span key={entry}>
            {entry}
            {index < meta.length - 1 ? " ·" : null}
          </span>
        ))}
      </div>

      {!locked ? (
        <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-rule/70 pt-3">
          <Button size="sm" variant="quiet" onClick={onEdit} disabled={busy}>
            <Pencil className="h-3 w-3" aria-hidden="true" />
            Edit
          </Button>
          {rule.reviewStatus !== "confirmed" ? (
            <Button size="sm" variant="quiet" onClick={() => onReview("confirmed")} disabled={busy}>
              <Check className="h-3 w-3" aria-hidden="true" />
              Confirm
            </Button>
          ) : null}
          {rule.reviewStatus !== "rejected" ? (
            <Button size="sm" variant="quiet" onClick={() => onReview("rejected")} disabled={busy}>
              <XCircle className="h-3 w-3" aria-hidden="true" />
              Reject
            </Button>
          ) : null}
          {rule.reviewStatus !== "deferred" ? (
            <Button size="sm" variant="quiet" onClick={() => onReview("deferred")} disabled={busy}>
              <Clock3 className="h-3 w-3" aria-hidden="true" />
              Defer
            </Button>
          ) : null}
          <Button size="sm" variant="quiet" onClick={onSupersede} disabled={busy}>
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            Supersede
          </Button>
          <Button
            size="sm"
            variant="quiet"
            className="ml-auto text-vermilion"
            onClick={onArchive}
            disabled={busy}
          >
            <Archive className="h-3 w-3" aria-hidden="true" />
            Archive
          </Button>
        </div>
      ) : (
        <p className="mt-3 border-t border-rule/70 pt-3 text-meta text-ink-faint">
          Superseded rules are read-only.
        </p>
      )}

      <div className="mt-4 border-t border-rule/70 pt-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="eyebrow text-ink-faint">
            Exceptions · {formatNumber(rule.exceptions.length)}
          </h4>
          {!locked ? (
            <Button size="sm" variant="quiet" onClick={onAddException}>
              <Plus className="h-3 w-3" aria-hidden="true" />
              Add exception
            </Button>
          ) : null}
        </div>
        {rule.exceptions.length === 0 ? (
          <p className="mt-1 text-meta text-ink-faint">No exceptions recorded.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {rule.exceptions.map((exception) => (
              <li key={exception.id} className="border border-rule/70 px-3 py-2">
                <p className="whitespace-pre-wrap text-sm text-ink">{exception.description}</p>
                <p className="mt-1 text-meta text-ink-faint">
                  {[
                    exception.scopeEntityName ? `Applies to ${exception.scopeEntityName}` : null,
                    exception.eventTitle ? `At ${exception.eventTitle}` : null,
                    exception.validFrom || exception.validTo
                      ? `Valid · ${exception.validFrom ?? "…"}${exception.validTo ? ` to ${exception.validTo}` : ""}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Applies within the rule's own frame and timeline."}
                </p>
                {!locked ? (
                  <div className="mt-1 flex gap-1">
                    <Button size="sm" variant="quiet" onClick={() => onEditException(exception)}>
                      Edit exception
                    </Button>
                    <Button size="sm" variant="quiet" onClick={() => onArchiveException(exception)}>
                      Archive exception
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-4 border-t border-rule/70 pt-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="eyebrow text-ink-faint">
            Interpretations · {formatNumber(rule.interpretations.length)}
          </h4>
          {!locked ? (
            <Button size="sm" variant="quiet" onClick={onAddInterpretation}>
              <Plus className="h-3 w-3" aria-hidden="true" />
              Add interpretation
            </Button>
          ) : null}
        </div>
        {rule.interpretations.length === 0 ? (
          <p className="mt-1 text-meta text-ink-faint">No interpretations recorded.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {rule.interpretations.map((entry) => (
              <li key={entry.id} className="border border-rule/70 px-3 py-2">
                <p className="font-serif text-sm text-ink">{entry.label}</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-ink-soft">
                  {entry.interpretation}
                </p>
                <p className="mt-1 text-meta text-ink-faint">
                  {WORLD_RULE_CERTAINTY_LABELS[entry.certainty]}
                  {entry.sourceEntityName ? ` · Source entity · ${entry.sourceEntityName}` : ""}
                </p>
                {!locked ? (
                  <div className="mt-1 flex gap-1">
                    <Button size="sm" variant="quiet" onClick={() => onEditInterpretation(entry)}>
                      Edit interpretation
                    </Button>
                    <Button
                      size="sm"
                      variant="quiet"
                      onClick={() => onArchiveInterpretation(entry)}
                    >
                      Archive interpretation
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-4 border-t border-rule/70 pt-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="eyebrow text-ink-faint">
            Evidence · {formatNumber(rule.evidence.length)}
          </h4>
          {!locked ? (
            <Button size="sm" variant="quiet" onClick={onAttachEvidence}>
              Attach
            </Button>
          ) : null}
        </div>
        {rule.evidence.length === 0 ? (
          <p className="mt-2 text-meta text-ink-faint">
            Author-entered. No source passage attached.
          </p>
        ) : (
          <ul className="mt-2 space-y-3">
            {rule.evidence.map((evidence) => (
              <EvidenceCard
                key={evidence.id}
                evidence={evidence}
                removable={!locked}
                onRemove={() => onRemoveEvidence(evidence.id)}
                onOpenSource={onOpenSource}
              />
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}

function WorldRuleDialog({
  rule,
  entities,
  frames,
  timelines,
  ready,
  onClose,
  onSaved,
}: {
  rule?: WorldRule;
  entities: EntitySummary[];
  frames: NarrativeFrame[];
  timelines: NarrativeTimeline[];
  ready: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const titleRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState(rule?.title ?? "");
  const [statement, setStatement] = useState(rule?.statement ?? "");
  const [kind, setKind] = useState<WorldRuleKind>(rule?.kind ?? "physical");
  const [scope, setScope] = useState<WorldRuleScope>(rule?.scope ?? "global");
  const [scopeEntityId, setScopeEntityId] = useState(rule?.scopeEntityId ?? "");
  const [scopeCustomText, setScopeCustomText] = useState(rule?.scopeCustomText ?? "");
  const [frameId, setFrameId] = useState(rule?.frameId ?? "");
  const [timelineId, setTimelineId] = useState(rule?.timelineId ?? "");
  const [certainty, setCertainty] = useState<WorldRuleCertainty>(rule?.certainty ?? "certain");
  const [validFrom, setValidFrom] = useState(rule?.validFrom ?? "");
  const [validTo, setValidTo] = useState(rule?.validTo ?? "");
  const [error, setError] = useState<string | null>(null);
  const activeFrames = frames.filter((frame) => !frame.archivedAt);
  const activeTimelines = timelines.filter((timeline) => !timeline.archivedAt);
  const selectedFrameId = frameId || activeFrames[0]?.id || "";

  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  const save = useMutation({
    mutationFn: () =>
      command("save_world_rule", {
        input: {
          ruleId: rule?.id ?? null,
          title,
          statement,
          kind,
          scope,
          scopeEntityId: scope === "entity" ? scopeEntityId || null : null,
          scopeCustomText: scope === "custom" ? scopeCustomText || null : null,
          frameId: selectedFrameId,
          timelineId: timelineId || null,
          certainty,
          validFrom: validFrom.trim() || null,
          validTo: validTo.trim() || null,
        },
      }),
    onSuccess: onSaved,
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (save.isPending) return;
    setError(null);
    save.mutate();
  };
  const canSave =
    ready &&
    title.trim().length > 0 &&
    statement.trim().length > 0 &&
    Boolean(selectedFrameId) &&
    (scope !== "entity" || Boolean(scopeEntityId)) &&
    (scope !== "custom" || scopeCustomText.trim().length > 0);

  return (
    <Dialog open onOpenChange={(next) => !save.isPending && !next && onClose()}>
      <DialogContent aria-describedby="world-rule-dialog-description" className="max-w-2xl">
        <DialogHeader>
          <p className="eyebrow text-vermilion">World rule</p>
          <DialogTitle>{rule ? "Edit world rule." : "Add a world rule."}</DialogTitle>
          <DialogDescription id="world-rule-dialog-description">
            Describe what normally holds in this world. Editing resets review to Unreviewed.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} onKeyDown={modEnter} className="mt-5 space-y-4">
          <div>
            <label htmlFor="rule-title" className="eyebrow block text-ink-faint">
              Title
            </label>
            <input
              ref={titleRef}
              id="rule-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className={fieldClass}
              maxLength={200}
            />
          </div>
          <div>
            <label htmlFor="rule-statement" className="eyebrow block text-ink-faint">
              Statement
            </label>
            <textarea
              id="rule-statement"
              value={statement}
              onChange={(event) => setStatement(event.target.value)}
              className={`${fieldClass} min-h-24 py-2`}
              maxLength={4000}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="rule-kind" className="eyebrow block text-ink-faint">
                Kind
              </label>
              <select
                id="rule-kind"
                value={kind}
                onChange={(event) => setKind(event.target.value as WorldRuleKind)}
                className={fieldClass}
              >
                {WORLD_RULE_KINDS.map((value) => (
                  <option key={value} value={value}>
                    {WORLD_RULE_KIND_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="rule-scope" className="eyebrow block text-ink-faint">
                Scope
              </label>
              <select
                id="rule-scope"
                value={scope}
                onChange={(event) => setScope(event.target.value as WorldRuleScope)}
                className={fieldClass}
              >
                {WORLD_RULE_SCOPES.map((value) => (
                  <option key={value} value={value}>
                    {WORLD_RULE_SCOPE_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>
            {scope === "entity" ? (
              <div>
                <label htmlFor="rule-scope-entity" className="eyebrow block text-ink-faint">
                  Scope entity
                </label>
                <select
                  id="rule-scope-entity"
                  value={scopeEntityId}
                  disabled={!ready || save.isPending}
                  onChange={(event) => setScopeEntityId(event.target.value)}
                  className={fieldClass}
                >
                  <option value="">Choose an entity</option>
                  {entities.map((entity) => (
                    <option key={entity.id} value={entity.id}>
                      {entity.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            {scope === "custom" ? (
              <div>
                <label htmlFor="rule-scope-custom" className="eyebrow block text-ink-faint">
                  Custom scope
                </label>
                <input
                  id="rule-scope-custom"
                  value={scopeCustomText}
                  onChange={(event) => setScopeCustomText(event.target.value)}
                  className={fieldClass}
                  maxLength={200}
                />
              </div>
            ) : null}
            <div>
              <label htmlFor="rule-frame" className="eyebrow block text-ink-faint">
                Frame
              </label>
              <select
                id="rule-frame"
                value={selectedFrameId}
                disabled={!ready || save.isPending}
                onChange={(event) => setFrameId(event.target.value)}
                className={fieldClass}
              >
                <option value="">Choose a frame</option>
                {activeFrames.map((frame) => (
                  <option key={frame.id} value={frame.id}>
                    {frame.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="rule-timeline" className="eyebrow block text-ink-faint">
                Timeline
              </label>
              <select
                id="rule-timeline"
                value={timelineId}
                disabled={!ready || save.isPending}
                onChange={(event) => setTimelineId(event.target.value)}
                className={fieldClass}
              >
                <option value="">All timelines</option>
                {activeTimelines.map((timeline) => (
                  <option key={timeline.id} value={timeline.id}>
                    {timeline.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="rule-certainty" className="eyebrow block text-ink-faint">
                Certainty
              </label>
              <select
                id="rule-certainty"
                value={certainty}
                onChange={(event) => setCertainty(event.target.value as WorldRuleCertainty)}
                className={fieldClass}
              >
                {WORLD_RULE_CERTAINTIES.map((value) => (
                  <option key={value} value={value}>
                    {WORLD_RULE_CERTAINTY_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="rule-valid-from" className="eyebrow block text-ink-faint">
                Valid from
              </label>
              <input
                id="rule-valid-from"
                value={validFrom}
                onChange={(event) => setValidFrom(event.target.value)}
                className={fieldClass}
                maxLength={200}
              />
            </div>
            <div>
              <label htmlFor="rule-valid-to" className="eyebrow block text-ink-faint">
                Valid to
              </label>
              <input
                id="rule-valid-to"
                value={validTo}
                onChange={(event) => setValidTo(event.target.value)}
                className={fieldClass}
                maxLength={200}
              />
            </div>
          </div>
          {error ? (
            <p role="alert" className="text-sm text-vermilion">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <span className="mr-auto self-center text-meta text-ink-faint">
              Ctrl/Cmd+Enter to save
            </span>
            <Button type="button" variant="ghost" onClick={onClose} disabled={save.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canSave || save.isPending}>
              {save.isPending ? "Saving…" : rule ? "Save rule" : "Add rule"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RuleExceptionDialog({
  rule,
  exception,
  entities,
  events,
  ready,
  onClose,
  onSaved,
}: {
  rule: WorldRule;
  exception?: WorldRule["exceptions"][number];
  entities: EntitySummary[];
  events: NarrativeEvent[];
  ready: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const [description, setDescription] = useState(exception?.description ?? "");
  const [scopeEntityId, setScopeEntityId] = useState(exception?.scopeEntityId ?? "");
  const [eventId, setEventId] = useState(exception?.eventId ?? "");
  const [validFrom, setValidFrom] = useState(exception?.validFrom ?? "");
  const [validTo, setValidTo] = useState(exception?.validTo ?? "");
  const [error, setError] = useState<string | null>(null);
  const activeEntities = entities.filter((entity) => entity.status === "active");
  const activeEvents = events.filter((event) => !event.archivedAt);
  useEffect(() => {
    descriptionRef.current?.focus();
  }, []);
  const save = useMutation({
    mutationFn: () =>
      command("save_world_rule_exception", {
        input: {
          exceptionId: exception?.id ?? null,
          ruleId: rule.id,
          description,
          scopeEntityId: scopeEntityId || null,
          eventId: eventId || null,
          validFrom: validFrom.trim() || null,
          validTo: validTo.trim() || null,
        },
      }),
    onSuccess: onSaved,
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });
  return (
    <Dialog open onOpenChange={(next) => !save.isPending && !next && onClose()}>
      <DialogContent aria-describedby="rule-exception-description" className="max-w-xl">
        <DialogHeader>
          <p className="eyebrow text-vermilion">Exception</p>
          <DialogTitle>{exception ? "Edit rule exception." : "Add rule exception."}</DialogTitle>
          <DialogDescription id="rule-exception-description">
            An exception stays valid and never blocks a change. Adding or editing one resets the
            rule to Unreviewed.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (save.isPending) return;
            setError(null);
            save.mutate();
          }}
          onKeyDown={modEnter}
          className="mt-5 space-y-4"
        >
          <div>
            <label htmlFor="exception-description" className="eyebrow block text-ink-faint">
              Description
            </label>
            <textarea
              ref={descriptionRef}
              id="exception-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className={`${fieldClass} min-h-24 py-2`}
              maxLength={4000}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="exception-entity" className="eyebrow block text-ink-faint">
                Scope entity
              </label>
              <select
                id="exception-entity"
                value={scopeEntityId}
                disabled={!ready || save.isPending}
                onChange={(event) => setScopeEntityId(event.target.value)}
                className={fieldClass}
              >
                <option value="">Any entity</option>
                {activeEntities.map((entity) => (
                  <option key={entity.id} value={entity.id}>
                    {entity.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="exception-event" className="eyebrow block text-ink-faint">
                Event
              </label>
              <select
                id="exception-event"
                value={eventId}
                disabled={!ready || save.isPending}
                onChange={(event) => setEventId(event.target.value)}
                className={fieldClass}
              >
                <option value="">Any event</option>
                {activeEvents.map((event) => (
                  <option key={event.id} value={event.id}>
                    {event.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="exception-valid-from" className="eyebrow block text-ink-faint">
                Valid from
              </label>
              <input
                id="exception-valid-from"
                value={validFrom}
                onChange={(event) => setValidFrom(event.target.value)}
                className={fieldClass}
                maxLength={200}
              />
            </div>
            <div>
              <label htmlFor="exception-valid-to" className="eyebrow block text-ink-faint">
                Valid to
              </label>
              <input
                id="exception-valid-to"
                value={validTo}
                onChange={(event) => setValidTo(event.target.value)}
                className={fieldClass}
                maxLength={200}
              />
            </div>
          </div>
          {error ? (
            <p role="alert" className="text-sm text-vermilion">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <span className="mr-auto self-center text-meta text-ink-faint">
              Ctrl/Cmd+Enter to save
            </span>
            <Button type="button" variant="ghost" onClick={onClose} disabled={save.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={!description.trim() || save.isPending}>
              {save.isPending ? "Saving…" : exception ? "Save exception" : "Add exception"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RuleInterpretationDialog({
  rule,
  interpretation,
  entities,
  ready,
  onClose,
  onSaved,
}: {
  rule: WorldRule;
  interpretation?: WorldRule["interpretations"][number];
  entities: EntitySummary[];
  ready: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const labelRef = useRef<HTMLInputElement>(null);
  const [label, setLabel] = useState(interpretation?.label ?? "");
  const [text, setText] = useState(interpretation?.interpretation ?? "");
  const [sourceEntityId, setSourceEntityId] = useState(interpretation?.sourceEntityId ?? "");
  const [certainty, setCertainty] = useState<WorldRuleCertainty>(
    interpretation?.certainty ?? "certain",
  );
  const [error, setError] = useState<string | null>(null);
  const activeEntities = entities.filter((entity) => entity.status === "active");
  useEffect(() => {
    labelRef.current?.focus();
  }, []);
  const save = useMutation({
    mutationFn: () =>
      command("save_world_rule_interpretation", {
        input: {
          interpretationId: interpretation?.id ?? null,
          ruleId: rule.id,
          label,
          interpretation: text,
          sourceEntityId: sourceEntityId || null,
          certainty,
        },
      }),
    onSuccess: onSaved,
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });
  return (
    <Dialog open onOpenChange={(next) => !save.isPending && !next && onClose()}>
      <DialogContent aria-describedby="rule-interpretation-description" className="max-w-xl">
        <DialogHeader>
          <p className="eyebrow text-vermilion">Interpretation</p>
          <DialogTitle>
            {interpretation ? "Edit interpretation." : "Add interpretation."}
          </DialogTitle>
          <DialogDescription id="rule-interpretation-description">
            Record a reading of the rule. Adding or editing one resets the rule to Unreviewed.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (save.isPending) return;
            setError(null);
            save.mutate();
          }}
          onKeyDown={modEnter}
          className="mt-5 space-y-4"
        >
          <div>
            <label htmlFor="interpretation-label" className="eyebrow block text-ink-faint">
              Label
            </label>
            <input
              ref={labelRef}
              id="interpretation-label"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              className={fieldClass}
              maxLength={200}
            />
          </div>
          <div>
            <label htmlFor="interpretation-text" className="eyebrow block text-ink-faint">
              Interpretation
            </label>
            <textarea
              id="interpretation-text"
              value={text}
              onChange={(event) => setText(event.target.value)}
              className={`${fieldClass} min-h-24 py-2`}
              maxLength={4000}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="interpretation-source" className="eyebrow block text-ink-faint">
                Source entity
              </label>
              <select
                id="interpretation-source"
                value={sourceEntityId}
                disabled={!ready || save.isPending}
                onChange={(event) => setSourceEntityId(event.target.value)}
                className={fieldClass}
              >
                <option value="">No source entity</option>
                {activeEntities.map((entity) => (
                  <option key={entity.id} value={entity.id}>
                    {entity.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="interpretation-certainty" className="eyebrow block text-ink-faint">
                Certainty
              </label>
              <select
                id="interpretation-certainty"
                value={certainty}
                onChange={(event) => setCertainty(event.target.value as WorldRuleCertainty)}
                className={fieldClass}
              >
                {WORLD_RULE_CERTAINTIES.map((value) => (
                  <option key={value} value={value}>
                    {WORLD_RULE_CERTAINTY_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {error ? (
            <p role="alert" className="text-sm text-vermilion">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <span className="mr-auto self-center text-meta text-ink-faint">
              Ctrl/Cmd+Enter to save
            </span>
            <Button type="button" variant="ghost" onClick={onClose} disabled={save.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={!label.trim() || !text.trim() || save.isPending}>
              {save.isPending
                ? "Saving…"
                : interpretation
                  ? "Save interpretation"
                  : "Add interpretation"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
