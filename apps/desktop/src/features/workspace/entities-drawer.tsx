import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Archive,
  Ban,
  Check,
  Clock3,
  ExternalLink,
  Link2,
  Loader2,
  Pencil,
  Plus,
  Search,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type {
  CommittedBlocks,
  DocumentSummary,
  EntityDetail,
  EntityEvidence,
  EntityFact,
  EntityKind,
  EntitySummary,
  FactFrame,
  FactReviewStatus,
  FactValueType,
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
import { Input } from "@/components/ui/input";

interface EntitiesDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documents: DocumentSummary[];
  onOpenSource: (documentId: string, blockIndex: number, excerpt: string) => void;
}

const KIND_LABELS: Record<EntityKind, string> = {
  character: "Character",
  location: "Location",
  organization: "Organization",
  object: "Object",
  creature: "Creature",
  concept: "Concept",
  event: "Event",
  group: "Group",
  institution: "Institution",
  other: "Other",
};

const FRAME_LABELS: Record<FactFrame, string> = {
  objective: "Objective",
  narrator: "Narrator",
  character: "Character account",
  legend: "Legend",
  dream: "Dream",
  vision: "Vision",
  hypothetical: "Hypothetical",
  forged: "Forged",
  embedded: "Embedded story",
  readerInference: "Reader inference",
  unresolved: "Unresolved",
};

const REVIEW_LABELS: Record<FactReviewStatus, string> = {
  unreviewed: "Unreviewed",
  confirmed: "Confirmed",
  rejected: "Rejected",
  deferred: "Deferred",
  superseded: "Superseded",
};

const VALUE_LABELS: Record<FactValueType, string> = {
  entity: "Another entity",
  text: "Text",
  number: "Number",
  boolean: "True or false",
  date: "Date",
};

const ENTITY_KINDS = Object.keys(KIND_LABELS) as EntityKind[];
const FACT_FRAMES = Object.keys(FRAME_LABELS) as FactFrame[];
const VALUE_TYPES = Object.keys(VALUE_LABELS) as FactValueType[];

export function EntitiesDrawer({
  open,
  onOpenChange,
  documents,
  onOpenSource,
}: EntitiesDrawerProps) {
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<EntityKind | "">("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [factTarget, setFactTarget] = useState<{ entityId: string; fact?: EntityFact } | null>(
    null,
  );
  const [evidenceFact, setEvidenceFact] = useState<EntityFact | null>(null);

  useEffect(() => {
    if (!open) return;
    void queryClient.invalidateQueries({ queryKey: ["entities"] });
    void queryClient.invalidateQueries({ queryKey: ["entity"] });
  }, [open, queryClient]);

  const entities = useQuery({
    queryKey: queryKeys.entities(query, kind || null),
    queryFn: () =>
      command("list_entities", {
        filter: { query: query.trim() || null, kind: kind || null },
      }),
    enabled: open,
  });

  const allEntities = useQuery({
    queryKey: queryKeys.entities("", null),
    queryFn: () => command("list_entities", { filter: { query: null, kind: null } }),
    enabled: open,
  });

  const activeId = useMemo(() => {
    if (selectedId && entities.data?.some((entity) => entity.id === selectedId)) return selectedId;
    return entities.data?.[0]?.id ?? null;
  }, [entities.data, selectedId]);

  const detail = useQuery({
    queryKey: queryKeys.entity(activeId ?? "none"),
    queryFn: () => command("get_entity", { entityId: activeId ?? "" }),
    enabled: open && Boolean(activeId),
  });

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["entities"] }),
      queryClient.invalidateQueries({ queryKey: ["entity"] }),
    ]);
  };

  const archive = useMutation({
    mutationFn: (entityId: string) => command("archive_entity", { entityId }),
    onSuccess: async () => {
      setSelectedId(null);
      await refresh();
      toast.success("Entity archived.", {
        description: "Its aliases and facts stay in the project record.",
      });
    },
    onError: (error) => {
      toast.error("Could not archive the entity.", { description: errorMessage(error) });
    },
  });

  const addAlias = useMutation({
    mutationFn: (input: { entityId: string; name: string }) =>
      command("add_entity_alias", { input }),
    onSuccess: async () => {
      await refresh();
    },
    onError: (error) => {
      toast.error("Could not add the alias.", { description: errorMessage(error) });
    },
  });

  const removeAlias = useMutation({
    mutationFn: (aliasId: string) => command("remove_entity_alias", { aliasId }),
    onSuccess: async () => {
      await refresh();
    },
    onError: (error) => {
      toast.error("Could not remove the alias.", { description: errorMessage(error) });
    },
  });

  const reviewFact = useMutation({
    mutationFn: (input: { factId: string; status: FactReviewStatus; note: string | null }) =>
      command("review_fact", { input }),
    onSuccess: async () => {
      await refresh();
    },
    onError: (error) => {
      toast.error("Could not change the review state.", { description: errorMessage(error) });
    },
  });

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          className="left-auto right-0 top-0 flex h-full w-full max-w-[48rem] translate-x-0 translate-y-0 flex-col border-y-0 border-r-0 border-l border-rule p-0 data-[state=open]:animate-[drawer-in_260ms_var(--ease-soft)]"
          aria-describedby="entities-description"
        >
          <DialogHeader className="shrink-0 border-b border-rule px-6 py-5">
            <p className="eyebrow text-vermilion">Story knowledge</p>
            <DialogTitle className="mt-1 text-[1.9rem]">Entities</DialogTitle>
            <DialogDescription id="entities-description">
              Characters, places, and things you have entered yourself. Ambiguous names stay
              separate until you decide otherwise.
            </DialogDescription>
          </DialogHeader>

          <div className="flex min-h-0 flex-1 flex-col md:flex-row">
            <aside
              className="flex w-full shrink-0 flex-col border-b border-rule md:w-[18.5rem] md:border-b-0 md:border-r"
              aria-label="Entity list"
            >
              <div className="space-y-3 border-b border-rule px-4 py-4">
                <label htmlFor="entity-search" className="sr-only">
                  Filter entities
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-0 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint"
                    aria-hidden="true"
                  />
                  <Input
                    id="entity-search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Filter by name or alias"
                    className="h-9 pl-6 text-sm"
                    autoComplete="off"
                    spellCheck={false}
                  />
                </div>
                <label htmlFor="entity-kind-filter" className="sr-only">
                  Filter by kind
                </label>
                <select
                  id="entity-kind-filter"
                  value={kind}
                  onChange={(event) => setKind(event.target.value as EntityKind | "")}
                  className="h-9 w-full border border-rule bg-paper-raised px-2 font-sans text-xs text-ink-soft focus-visible:outline-vermilion"
                >
                  <option value="">All kinds</option>
                  {ENTITY_KINDS.map((value) => (
                    <option key={value} value={value}>
                      {KIND_LABELS[value]}
                    </option>
                  ))}
                </select>
                <Button className="w-full" size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  New entity
                </Button>
              </div>

              <div className="scroll-thin min-h-[9rem] flex-1 overflow-y-auto md:max-h-none">
                {entities.isPending ? (
                  <div className="flex items-center gap-2 px-4 py-8 text-sm text-ink-soft">
                    <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
                    Reading entities…
                  </div>
                ) : entities.isError ? (
                  <p className="px-4 py-6 text-sm text-vermilion" role="alert">
                    {errorMessage(entities.error)}
                  </p>
                ) : entities.data.length === 0 ? (
                  <div className="px-4 py-8">
                    <Users className="h-5 w-5 text-ink-faint" aria-hidden="true" />
                    <p className="mt-3 font-serif text-lg text-ink">
                      {query || kind ? "No matching entities." : "No entities yet."}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-ink-soft">
                      {query || kind
                        ? "Clear the filter to see the whole cast."
                        : "Add a character, place, or object to begin the story record."}
                    </p>
                  </div>
                ) : (
                  <ul className="divide-y divide-rule/70">
                    {entities.data.map((entity) => (
                      <li key={entity.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedId(entity.id)}
                          aria-current={entity.id === activeId ? "true" : undefined}
                          className={cn(
                            "w-full px-4 py-3 text-left transition-colors hover:bg-paper-deep/35 focus-visible:outline-vermilion",
                            entity.id === activeId && "bg-paper-deep/50",
                          )}
                        >
                          <span className="block font-serif text-[1.02rem] leading-tight text-ink">
                            {entity.name}
                          </span>
                          <span className="mt-1 flex items-center justify-between gap-2 font-mono text-[0.56rem] uppercase tracking-[0.1em] text-ink-faint">
                            <span>{KIND_LABELS[entity.kind]}</span>
                            <span>
                              {formatNumber(entity.factCount)} fact
                              {entity.factCount === 1 ? "" : "s"}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </aside>

            <section className="scroll-thin min-h-0 flex-1 overflow-y-auto" aria-live="polite">
              {!activeId ? (
                <div className="flex h-full min-h-[18rem] items-center justify-center px-8 text-center">
                  <div className="max-w-xs">
                    <Users className="mx-auto h-6 w-6 text-ink-faint" aria-hidden="true" />
                    <p className="mt-4 font-serif text-xl text-ink">
                      Choose an entity, or make the first one.
                    </p>
                    <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                      Every fact can point back to the passage that supports it.
                    </p>
                  </div>
                </div>
              ) : detail.isPending ? (
                <div className="flex items-center gap-2 px-6 py-10 text-sm text-ink-soft">
                  <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
                  Opening the record…
                </div>
              ) : detail.isError || !detail.data ? (
                <div className="px-6 py-8 text-sm text-vermilion" role="alert">
                  <AlertTriangle className="mb-2 h-4 w-4" aria-hidden="true" />
                  {detail.error ? errorMessage(detail.error) : "This entity could not be read."}
                </div>
              ) : (
                <EntityRecord
                  detail={detail.data}
                  aliasBusy={addAlias.isPending}
                  onAddAlias={(name) => {
                    if (name.trim()) addAlias.mutate({ entityId: detail.data.entity.id, name });
                  }}
                  onRemoveAlias={(aliasId) => removeAlias.mutate(aliasId)}
                  onEdit={() => setEditOpen(true)}
                  onArchive={() => archive.mutate(detail.data.entity.id)}
                  archiving={archive.isPending}
                  onAddFact={() => setFactTarget({ entityId: detail.data.entity.id })}
                  onEditFact={(fact) => setFactTarget({ entityId: detail.data.entity.id, fact })}
                  onReview={(factId, status) => reviewFact.mutate({ factId, status, note: null })}
                  reviewing={reviewFact.isPending}
                  onAddEvidence={setEvidenceFact}
                  onRemoveEvidence={(factId, evidenceId) => {
                    void command("unlink_fact_evidence", { factId, evidenceId })
                      .then(refresh)
                      .catch((error) =>
                        toast.error("Could not remove the evidence.", {
                          description: errorMessage(error),
                        }),
                      );
                  }}
                  onOpenSource={onOpenSource}
                />
              )}
            </section>
          </div>
        </DialogContent>
      </Dialog>

      {createOpen ? (
        <EntityDialog
          open
          onOpenChange={setCreateOpen}
          onSaved={async (entity) => {
            setSelectedId(entity.id);
            await refresh();
            setCreateOpen(false);
          }}
        />
      ) : null}
      {editOpen && detail.data ? (
        <EntityDialog
          open
          onOpenChange={setEditOpen}
          entity={detail.data.entity}
          onSaved={async () => {
            await refresh();
            setEditOpen(false);
          }}
        />
      ) : null}
      {factTarget ? (
        <FactDialog
          key={factTarget.fact?.id ?? "new-fact"}
          open
          onOpenChange={(next) => {
            if (!next) setFactTarget(null);
          }}
          entityId={factTarget.entityId}
          fact={factTarget.fact}
          entities={allEntities.data ?? []}
          onSaved={async () => {
            await refresh();
            setFactTarget(null);
          }}
        />
      ) : null}
      {evidenceFact ? (
        <EvidenceDialog
          open
          onOpenChange={(next) => {
            if (!next) setEvidenceFact(null);
          }}
          fact={evidenceFact}
          documents={documents}
          onSaved={async () => {
            await refresh();
            setEvidenceFact(null);
          }}
        />
      ) : null}
    </>
  );
}

function EntityRecord({
  detail,
  aliasBusy,
  onAddAlias,
  onRemoveAlias,
  onEdit,
  onArchive,
  archiving,
  onAddFact,
  onEditFact,
  onReview,
  reviewing,
  onAddEvidence,
  onRemoveEvidence,
  onOpenSource,
}: {
  detail: EntityDetail;
  aliasBusy: boolean;
  onAddAlias: (name: string) => void;
  onRemoveAlias: (aliasId: string) => void;
  onEdit: () => void;
  onArchive: () => void;
  archiving: boolean;
  onAddFact: () => void;
  onEditFact: (fact: EntityFact) => void;
  onReview: (factId: string, status: FactReviewStatus) => void;
  reviewing: boolean;
  onAddEvidence: (fact: EntityFact) => void;
  onRemoveEvidence: (factId: string, evidenceId: string) => void;
  onOpenSource: (documentId: string, blockIndex: number, excerpt: string) => void;
}) {
  const [aliasName, setAliasName] = useState("");
  const entity = detail.entity;

  const submitAlias = (event: FormEvent) => {
    event.preventDefault();
    if (!aliasName.trim() || aliasBusy) return;
    onAddAlias(aliasName.trim());
    setAliasName("");
  };

  return (
    <div className="pb-10">
      <header className="border-b border-rule px-6 py-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="eyebrow text-vermilion">{KIND_LABELS[entity.kind]}</p>
            <h2 className="mt-2 font-serif text-[2rem] leading-tight tracking-[-0.01em]">
              {entity.name}
            </h2>
          </div>
          <div className="flex gap-1">
            <Button size="sm" variant="ghost" onClick={onEdit}>
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Edit
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={onArchive}
              disabled={archiving}
              aria-label={`Archive ${entity.name}`}
            >
              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
              Archive
            </Button>
          </div>
        </div>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-soft">
          {entity.description || "No description yet."}
        </p>
      </header>

      <section className="border-b border-rule px-6 py-5" aria-labelledby="aliases-heading">
        <div className="flex items-baseline justify-between gap-3">
          <h3 id="aliases-heading" className="eyebrow text-ink-faint">
            Names and aliases
          </h3>
          <span className="font-mono text-[0.58rem] uppercase tracking-[0.1em] text-ink-faint">
            {formatNumber(detail.aliases.length)}
          </span>
        </div>
        <ul className="mt-3 space-y-2">
          {detail.aliases.map((alias) => (
            <li
              key={alias.id}
              className="flex flex-wrap items-start justify-between gap-2 border-b border-rule/60 pb-2 last:border-0"
            >
              <div className="min-w-0">
                <p className="text-sm text-ink">
                  {alias.name}
                  {alias.isPrimary ? (
                    <span className="ml-2 font-mono text-[0.55rem] uppercase tracking-[0.1em] text-ink-faint">
                      Primary
                    </span>
                  ) : null}
                </p>
                {alias.otherEntities.length > 0 ? (
                  <p className="mt-1 flex items-start gap-1.5 text-[0.68rem] leading-relaxed text-brass">
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                    Also used by {alias.otherEntities.map((other) => other.name).join(", ")}. These
                    remain separate.
                  </p>
                ) : null}
              </div>
              {!alias.isPrimary ? (
                <Button
                  size="icon-sm"
                  variant="quiet"
                  onClick={() => onRemoveAlias(alias.id)}
                  aria-label={`Remove alias ${alias.name}`}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
        <form onSubmit={submitAlias} className="mt-4 flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <label htmlFor="new-alias" className="eyebrow block text-ink-faint">
              Add alias
            </label>
            <Input
              id="new-alias"
              value={aliasName}
              onChange={(event) => setAliasName(event.target.value)}
              className="h-9 text-sm"
              placeholder="A title, nickname, or disguise"
              maxLength={200}
            />
          </div>
          <Button
            type="submit"
            size="sm"
            variant="outline"
            disabled={!aliasName.trim() || aliasBusy}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add
          </Button>
        </form>
      </section>

      <section className="px-6 py-5" aria-labelledby="facts-heading">
        <div className="flex items-center justify-between gap-3">
          <h3 id="facts-heading" className="eyebrow text-ink-faint">
            Facts
          </h3>
          <Button size="sm" variant="outline" onClick={onAddFact}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add fact
          </Button>
        </div>
        {detail.facts.length === 0 ? (
          <p className="mt-4 border border-dashed border-rule px-4 py-6 text-center text-sm text-ink-soft">
            No facts yet. Record what this entity is, has, or does.
          </p>
        ) : (
          <ul className="mt-4 space-y-4">
            {detail.facts.map((fact) => (
              <FactCard
                key={fact.id}
                fact={fact}
                onEdit={() => onEditFact(fact)}
                onReview={(status) => onReview(fact.id, status)}
                reviewing={reviewing}
                onAddEvidence={() => onAddEvidence(fact)}
                onRemoveEvidence={(evidenceId) => onRemoveEvidence(fact.id, evidenceId)}
                onOpenSource={onOpenSource}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function FactCard({
  fact,
  onEdit,
  onReview,
  reviewing,
  onAddEvidence,
  onRemoveEvidence,
  onOpenSource,
}: {
  fact: EntityFact;
  onEdit: () => void;
  onReview: (status: FactReviewStatus) => void;
  reviewing: boolean;
  onAddEvidence: () => void;
  onRemoveEvidence: (evidenceId: string) => void;
  onOpenSource: (documentId: string, blockIndex: number, excerpt: string) => void;
}) {
  const [supersedeOpen, setSupersedeOpen] = useState(false);
  const object =
    fact.objectEntityName ?? fact.objectValue ?? (fact.valueType === "entity" ? "Unknown" : "—");
  return (
    <li className="border border-rule bg-paper/45">
      <div className="px-4 py-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="min-w-0 font-serif text-[1.02rem] leading-snug text-ink">
            <span className="text-ink-soft">{fact.predicate}</span>{" "}
            <span className="text-ink">{object}</span>
          </p>
          <span
            className={cn(
              "shrink-0 border px-2 py-0.5 font-mono text-[0.52rem] uppercase tracking-[0.1em]",
              fact.reviewStatus === "confirmed" && "border-moss/40 text-moss",
              fact.reviewStatus === "rejected" && "border-vermilion/40 text-vermilion",
              fact.reviewStatus === "deferred" && "border-brass/40 text-brass",
              fact.reviewStatus === "superseded" && "border-rule-strong text-ink-faint",
              fact.reviewStatus === "unreviewed" && "border-rule-strong text-ink-soft",
            )}
          >
            {REVIEW_LABELS[fact.reviewStatus]}
          </span>
        </div>
        <p className="mt-1 font-mono text-[0.56rem] uppercase tracking-[0.09em] text-ink-faint">
          {FRAME_LABELS[fact.frame]}
          {fact.timeline ? ` · ${fact.timeline}` : ""}
          {fact.valueType ? ` · ${VALUE_LABELS[fact.valueType]}` : ""}
        </p>
        {fact.reviewNote ? (
          <p className="mt-2 border-l border-rule-strong pl-2 text-[0.7rem] leading-relaxed text-ink-soft">
            {fact.reviewNote}
          </p>
        ) : null}
        {fact.reviewStatus === "superseded" ? (
          <p className="mt-2 text-[0.68rem] leading-relaxed text-ink-faint">
            This fact is kept as history. It cannot be edited or reviewed again.
          </p>
        ) : null}
        <div className="mt-3 flex flex-wrap items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={onEdit}
            disabled={reviewing || fact.reviewStatus === "superseded"}
          >
            <Pencil className="h-3 w-3" aria-hidden="true" />
            Edit
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onReview("confirmed")}
            disabled={
              reviewing || fact.reviewStatus === "confirmed" || fact.reviewStatus === "superseded"
            }
          >
            <Check className="h-3 w-3" aria-hidden="true" />
            Confirm
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onReview("rejected")}
            disabled={
              reviewing || fact.reviewStatus === "rejected" || fact.reviewStatus === "superseded"
            }
          >
            <XCircle className="h-3 w-3" aria-hidden="true" />
            Reject
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onReview("deferred")}
            disabled={
              reviewing || fact.reviewStatus === "deferred" || fact.reviewStatus === "superseded"
            }
          >
            <Clock3 className="h-3 w-3" aria-hidden="true" />
            Defer
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setSupersedeOpen(true)}
            disabled={reviewing || fact.reviewStatus === "superseded"}
          >
            <Ban className="h-3 w-3" aria-hidden="true" />
            Supersede
          </Button>
        </div>
        <Dialog open={supersedeOpen} onOpenChange={setSupersedeOpen}>
          <DialogContent aria-describedby={`supersede-description-${fact.id}`}>
            <DialogHeader>
              <p className="eyebrow text-vermilion">Terminal review</p>
              <DialogTitle>Supersede this fact?</DialogTitle>
              <DialogDescription id={`supersede-description-${fact.id}`}>
                A superseded fact stays in the record as history. It cannot be edited or reviewed
                again.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="mt-6">
              <Button variant="ghost" onClick={() => setSupersedeOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={() => {
                  setSupersedeOpen(false);
                  onReview("superseded");
                }}
              >
                Supersede fact
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <div className="border-t border-rule/70 px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <p className="eyebrow text-ink-faint">Evidence · {formatNumber(fact.evidence.length)}</p>
          <Button size="sm" variant="quiet" onClick={onAddEvidence}>
            <Link2 className="h-3 w-3" aria-hidden="true" />
            Attach
          </Button>
        </div>
        {fact.evidence.length === 0 ? (
          <p className="mt-2 text-[0.7rem] text-ink-faint">No source passage attached.</p>
        ) : (
          <ul className="mt-2 space-y-3">
            {fact.evidence.map((evidence) => (
              <EvidenceCard
                key={evidence.id}
                evidence={evidence}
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

function EvidenceCard({
  evidence,
  onRemove,
  onOpenSource,
}: {
  evidence: EntityEvidence;
  onRemove: () => void;
  onOpenSource: (documentId: string, blockIndex: number, excerpt: string) => void;
}) {
  const current = evidence.status === "current" && evidence.isCurrentRevision;
  return (
    <li className="border-l-2 border-rule-strong pl-3">
      <blockquote className="font-serif text-[0.86rem] leading-relaxed text-ink-soft">
        “{evidence.excerpt}”
      </blockquote>
      <p className="mt-1 font-mono text-[0.54rem] uppercase tracking-[0.09em] text-ink-faint">
        {evidence.documentTitle} · revision {evidence.revisionNumber} · {evidence.blockId}
      </p>
      {!current ? (
        <p className="mt-1 flex items-start gap-1.5 text-[0.68rem] leading-relaxed text-brass">
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
          Stale anchor. {evidence.staleReason ?? "The source changed."}
        </p>
      ) : null}
      <div className="mt-1 flex flex-wrap items-center gap-1">
        {current ? (
          <Button
            size="sm"
            variant="quiet"
            onClick={() => onOpenSource(evidence.documentId, evidence.blockIndex, evidence.excerpt)}
            aria-label={`Open source for ${evidence.documentTitle}`}
          >
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
            Open source
          </Button>
        ) : (
          <span className="px-2 py-1 text-[0.62rem] text-ink-faint">
            The quoted passage stays here.
          </span>
        )}
        <Button
          size="icon-sm"
          variant="quiet"
          onClick={onRemove}
          aria-label={`Remove evidence from ${evidence.documentTitle}`}
        >
          <X className="h-3 w-3" aria-hidden="true" />
        </Button>
      </div>
    </li>
  );
}

function EntityDialog({
  open,
  onOpenChange,
  entity,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entity?: EntitySummary;
  onSaved: (entity: EntitySummary) => Promise<void>;
}) {
  const [name, setName] = useState(entity?.name ?? "");
  const [kind, setKind] = useState<EntityKind>(entity?.kind ?? "character");
  const [description, setDescription] = useState(entity?.description ?? "");
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: () =>
      entity
        ? command("update_entity", {
            input: {
              entityId: entity.id,
              name: name.trim(),
              kind,
              description: description.trim() || null,
            },
          })
        : command("create_entity", {
            input: { name: name.trim(), kind, description: description.trim() || null },
          }),
    onSuccess: async (saved) => {
      toast.success(entity ? "Entity updated." : "Entity added.");
      await onSaved(saved);
    },
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || save.isPending) return;
    setError(null);
    save.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !save.isPending && onOpenChange(next)}>
      <DialogContent aria-describedby="entity-dialog-description">
        <DialogHeader>
          <p className="eyebrow text-vermilion">Story knowledge</p>
          <DialogTitle>{entity ? "Edit entity." : "Name a new entity."}</DialogTitle>
          <DialogDescription id="entity-dialog-description">
            The name is a label, not a unique key. Two characters may share it without merging.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="entity-name" className="eyebrow block text-ink-faint">
              Name
            </label>
            <Input
              id="entity-name"
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={200}
              className="mt-1 font-serif text-xl"
            />
          </div>
          <div>
            <label htmlFor="entity-kind" className="eyebrow block text-ink-faint">
              Kind
            </label>
            <select
              id="entity-kind"
              value={kind}
              onChange={(event) => setKind(event.target.value as EntityKind)}
              className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
            >
              {ENTITY_KINDS.map((value) => (
                <option key={value} value={value}>
                  {KIND_LABELS[value]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="entity-description" className="eyebrow block text-ink-faint">
              Description
            </label>
            <textarea
              id="entity-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={4}
              maxLength={4000}
              className="mt-2 w-full resize-y border border-rule bg-paper-raised px-3 py-2 text-sm leading-relaxed text-ink outline-none focus:border-vermilion"
            />
          </div>
          {error ? (
            <p
              className="border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-sm text-vermilion-deep"
              role="alert"
            >
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={save.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={!name.trim() || save.isPending}>
              {save.isPending ? "Saving…" : entity ? "Save changes" : "Add entity"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function FactDialog({
  open,
  onOpenChange,
  entityId,
  fact,
  entities,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entityId: string;
  fact?: EntityFact;
  entities: EntitySummary[];
  onSaved: () => Promise<void>;
}) {
  const [predicate, setPredicate] = useState(fact?.predicate ?? "");
  const [valueType, setValueType] = useState<FactValueType>(fact?.valueType ?? "text");
  const [objectEntityId, setObjectEntityId] = useState(fact?.objectEntityId ?? "");
  const [objectValue, setObjectValue] = useState(fact?.objectValue ?? "");
  const [frame, setFrame] = useState<FactFrame>(fact?.frame ?? "objective");
  const [timeline, setTimeline] = useState(fact?.timeline ?? "");
  const [validFrom, setValidFrom] = useState(fact?.validFrom ?? "");
  const [validTo, setValidTo] = useState(fact?.validTo ?? "");
  const [temporalNote, setTemporalNote] = useState(fact?.temporalNote ?? "");
  const [confidence, setConfidence] = useState(fact?.confidence?.toString() ?? "");
  const [error, setError] = useState<string | null>(null);
  const trimmedObjectValue = objectValue.trim();
  const objectIsValid =
    valueType === "entity"
      ? Boolean(objectEntityId)
      : valueType === "number"
        ? trimmedObjectValue !== "" && Number.isFinite(Number(trimmedObjectValue))
        : valueType === "boolean"
          ? trimmedObjectValue === "true" || trimmedObjectValue === "false"
          : trimmedObjectValue !== "";
  const canSubmit = Boolean(predicate.trim()) && objectIsValid;

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        predicate: predicate.trim(),
        objectEntityId: valueType === "entity" ? objectEntityId || null : null,
        objectValue: valueType === "entity" ? null : objectValue.trim() || null,
        valueType,
        frame,
        timeline: timeline.trim() || null,
        validFrom: validFrom.trim() || null,
        validTo: validTo.trim() || null,
        temporalNote: temporalNote.trim() || null,
        confidence: confidence.trim() ? Number(confidence) : null,
      };
      return fact
        ? command("update_fact", { input: { factId: fact.id, ...payload } })
        : command("create_fact", { input: { subjectEntityId: entityId, ...payload } });
    },
    onSuccess: async () => {
      toast.success(fact ? "Fact updated." : "Fact added.");
      await onSaved();
    },
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmit || save.isPending) return;
    setError(null);
    save.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !save.isPending && onOpenChange(next)}>
      <DialogContent className="max-w-2xl" aria-describedby="fact-dialog-description">
        <DialogHeader>
          <p className="eyebrow text-vermilion">Evidence-backed claim</p>
          <DialogTitle>{fact ? "Edit fact." : "Add a fact."}</DialogTitle>
          <DialogDescription id="fact-dialog-description">
            A fact is one claim. Contradictory claims can coexist; nothing becomes canon without
            your review.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="fact-predicate" className="eyebrow block text-ink-faint">
                Predicate
              </label>
              <Input
                id="fact-predicate"
                autoFocus
                value={predicate}
                onChange={(event) => setPredicate(event.target.value)}
                placeholder="carries, lives in, distrusts…"
                maxLength={160}
                className="mt-1"
              />
            </div>
            <div>
              <label htmlFor="fact-value-type" className="eyebrow block text-ink-faint">
                Object type
              </label>
              <select
                id="fact-value-type"
                value={valueType}
                onChange={(event) => setValueType(event.target.value as FactValueType)}
                className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
              >
                {VALUE_TYPES.map((value) => (
                  <option key={value} value={value}>
                    {VALUE_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {valueType === "entity" ? (
            <div>
              <label htmlFor="fact-object-entity" className="eyebrow block text-ink-faint">
                Object entity
              </label>
              <select
                id="fact-object-entity"
                value={objectEntityId}
                onChange={(event) => setObjectEntityId(event.target.value)}
                className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
              >
                <option value="">Choose an entity</option>
                {entities.map((entity) => (
                  <option key={entity.id} value={entity.id}>
                    {entity.name} · {KIND_LABELS[entity.kind]}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label htmlFor="fact-object-value" className="eyebrow block text-ink-faint">
                Object value
              </label>
              <Input
                id="fact-object-value"
                value={objectValue}
                onChange={(event) => setObjectValue(event.target.value)}
                placeholder={
                  valueType === "boolean"
                    ? "true or false"
                    : valueType === "number"
                      ? "A number"
                      : valueType === "date"
                        ? "A date or period"
                        : "A short value"
                }
                maxLength={2000}
                className="mt-1"
              />
            </div>
          )}
          {!objectIsValid && (predicate.trim() || objectValue.trim() || objectEntityId) ? (
            <p className="text-[0.68rem] leading-relaxed text-ink-soft">
              {valueType === "entity"
                ? "Choose an entity for the object."
                : valueType === "number"
                  ? "Enter a number for the object."
                  : valueType === "boolean"
                    ? "Enter true or false for the object."
                    : "Enter the value for this fact."}
            </p>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="fact-frame" className="eyebrow block text-ink-faint">
                Narrative frame
              </label>
              <select
                id="fact-frame"
                value={frame}
                onChange={(event) => setFrame(event.target.value as FactFrame)}
                className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
              >
                {FACT_FRAMES.map((value) => (
                  <option key={value} value={value}>
                    {FRAME_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="fact-timeline" className="eyebrow block text-ink-faint">
                Timeline
              </label>
              <Input
                id="fact-timeline"
                value={timeline}
                onChange={(event) => setTimeline(event.target.value)}
                placeholder="Main line, past, branch…"
                maxLength={200}
                className="mt-1"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="fact-valid-from" className="eyebrow block text-ink-faint">
                Valid from
              </label>
              <Input
                id="fact-valid-from"
                value={validFrom}
                onChange={(event) => setValidFrom(event.target.value)}
                maxLength={200}
                className="mt-1"
              />
            </div>
            <div>
              <label htmlFor="fact-valid-to" className="eyebrow block text-ink-faint">
                Valid to
              </label>
              <Input
                id="fact-valid-to"
                value={validTo}
                onChange={(event) => setValidTo(event.target.value)}
                maxLength={200}
                className="mt-1"
              />
            </div>
          </div>

          <div>
            <label htmlFor="fact-temporal-note" className="eyebrow block text-ink-faint">
              Time note
            </label>
            <Input
              id="fact-temporal-note"
              value={temporalNote}
              onChange={(event) => setTemporalNote(event.target.value)}
              placeholder="Before the siege, three winters ago…"
              maxLength={200}
              className="mt-1"
            />
          </div>

          <div>
            <label htmlFor="fact-confidence" className="eyebrow block text-ink-faint">
              Confidence (optional, 0 to 1)
            </label>
            <Input
              id="fact-confidence"
              type="number"
              min="0"
              max="1"
              step="0.05"
              value={confidence}
              onChange={(event) => setConfidence(event.target.value)}
              className="mt-1 max-w-40"
            />
          </div>

          {error ? (
            <p
              className="border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-sm text-vermilion-deep"
              role="alert"
            >
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={save.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canSubmit || save.isPending}>
              {save.isPending ? "Saving…" : fact ? "Save fact" : "Add fact"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EvidenceDialog({
  open,
  onOpenChange,
  fact,
  documents,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fact: EntityFact | null;
  documents: DocumentSummary[];
  onSaved: () => Promise<void>;
}) {
  const [documentId, setDocumentId] = useState(documents[0]?.id ?? "");
  const [blockIndex, setBlockIndex] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const blocks = useQuery({
    queryKey: queryKeys.committedBlocks(documentId, "current"),
    queryFn: () => command("list_committed_blocks", { documentId, revisionId: null }),
    enabled: open && Boolean(documentId),
  });

  const activeBlockIndex = blockIndex ?? blocks.data?.blocks[0]?.blockIndex ?? null;
  const selectedBlock = blocks.data?.blocks.find((block) => block.blockIndex === activeBlockIndex);

  const save = useMutation({
    mutationFn: (data: CommittedBlocks) => {
      if (!fact || activeBlockIndex === null) {
        throw new Error("Choose a source block first.");
      }
      return command("link_fact_evidence", {
        input: {
          factId: fact.id,
          documentId,
          revisionId: data.revisionId,
          blockIndex: activeBlockIndex,
          charStart: null,
          charEnd: null,
        },
      });
    },
    onSuccess: async () => {
      toast.success("Evidence attached.", {
        description: "The anchor points at this committed revision.",
      });
      await onSaved();
    },
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!blocks.data || !selectedBlock || save.isPending) return;
    setError(null);
    save.mutate(blocks.data);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !save.isPending && onOpenChange(next)}>
      <DialogContent aria-describedby="evidence-dialog-description">
        <DialogHeader>
          <p className="eyebrow text-vermilion">Source passage</p>
          <DialogTitle>Attach evidence.</DialogTitle>
          <DialogDescription id="evidence-dialog-description">
            Evidence points at a committed revision and one top-level block. Drafts are never used.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="evidence-document" className="eyebrow block text-ink-faint">
              Document
            </label>
            <select
              id="evidence-document"
              value={documentId}
              onChange={(event) => {
                setDocumentId(event.target.value);
                setBlockIndex(null);
              }}
              className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
            >
              {documents.map((document) => (
                <option key={document.id} value={document.id}>
                  {document.title}
                </option>
              ))}
            </select>
          </div>

          {documents.length === 0 ? (
            <p className="text-sm text-ink-soft">
              This project has no active document to quote. Create a chapter first.
            </p>
          ) : blocks.isPending ? (
            <div className="flex items-center gap-2 text-sm text-ink-soft">
              <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
              Reading committed blocks…
            </div>
          ) : blocks.isError ? (
            <p className="text-sm text-vermilion" role="alert">
              {errorMessage(blocks.error)}
            </p>
          ) : blocks.data.blocks.length === 0 ? (
            <p className="text-sm text-ink-soft">
              This revision has no text blocks to anchor. Save a revision with text first.
            </p>
          ) : (
            <div>
              <label htmlFor="evidence-block" className="eyebrow block text-ink-faint">
                Block
              </label>
              <select
                id="evidence-block"
                value={activeBlockIndex ?? ""}
                onChange={(event) => setBlockIndex(Number(event.target.value))}
                className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
              >
                {blocks.data.blocks.map((block) => (
                  <option key={block.blockId} value={block.blockIndex}>
                    {block.blockId} · {block.text.slice(0, 80)}
                    {block.text.length > 80 ? "…" : ""}
                  </option>
                ))}
              </select>
              <div className="mt-3 border-l-2 border-rule-strong pl-3">
                <p className="font-serif text-sm leading-relaxed text-ink-soft">
                  “{selectedBlock?.text ?? "Choose a block."}”
                </p>
                <p className="mt-1 font-mono text-[0.55rem] uppercase tracking-[0.09em] text-ink-faint">
                  Revision {blocks.data.revisionId.slice(0, 8)} · {selectedBlock?.blockId ?? "—"}
                </p>
              </div>
            </div>
          )}

          {error ? (
            <p
              className="border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-sm text-vermilion-deep"
              role="alert"
            >
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={save.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={!blocks.data || !selectedBlock || save.isPending}>
              {save.isPending ? "Attaching…" : "Attach evidence"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
