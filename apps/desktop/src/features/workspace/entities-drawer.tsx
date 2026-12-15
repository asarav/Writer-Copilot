import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2, Plus, Search, Users } from "lucide-react";
import { toast } from "sonner";
import type {
  DocumentSummary,
  EntityFact,
  EntityKind,
  EntityRelationship,
  FactReviewStatus,
  RelationshipReviewStatus,
  WorldProfile,
} from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatNumber } from "@/lib/format";
import { isEditableTarget } from "@/lib/keyboard";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import type { SourceOpenHandler } from "@/features/workspace/source-target";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { KIND_LABELS, ENTITY_KINDS } from "@/features/workspace/entity-model";
import { EntityRecord } from "@/features/workspace/entity-records";
import {
  EntityDialog,
  FactDialog,
  RelationshipDialog,
  EvidenceDialog,
} from "@/features/workspace/entity-dialogs";

interface EntitiesDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documents: DocumentSummary[];
  focusEntityId?: string | null;
  onOpenSource: SourceOpenHandler;
}

export function EntitiesDrawer({
  open,
  onOpenChange,
  documents,
  focusEntityId,
  onOpenSource,
}: EntitiesDrawerProps) {
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<EntityKind | "">("");
  const [selectedId, setSelectedId] = useState<string | null>(focusEntityId ?? null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [factTarget, setFactTarget] = useState<{ entityId: string; fact?: EntityFact } | null>(
    null,
  );
  const [evidenceFact, setEvidenceFact] = useState<EntityFact | null>(null);
  const [relationshipTarget, setRelationshipTarget] = useState<{
    entityId: string;
    relationship?: EntityRelationship;
  } | null>(null);
  const [relationshipEvidence, setRelationshipEvidence] = useState<EntityRelationship | null>(null);
  const [worldEvidence, setWorldEvidence] = useState<WorldProfile | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleShortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key !== "/" || isEditableTarget(event.target)) return;
      if (document.querySelectorAll('[role="dialog"]').length > 1) return;
      event.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    void queryClient.invalidateQueries({ queryKey: ["entities"] });
    void queryClient.invalidateQueries({ queryKey: ["entity"] });
    void queryClient.invalidateQueries({ queryKey: ["world-profile"] });
    void queryClient.invalidateQueries({ queryKey: ["character-profile"] });
    void queryClient.invalidateQueries({ queryKey: ["character-states"] });
    void queryClient.invalidateQueries({ queryKey: ["world-transitions"] });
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

  const relationships = useQuery({
    queryKey: queryKeys.relationships(activeId ?? "none"),
    queryFn: () => command("list_entity_relationships", { entityId: activeId ?? "" }),
    enabled: open && Boolean(activeId),
    staleTime: 0,
  });

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["entities"] }),
      queryClient.invalidateQueries({ queryKey: ["entity"] }),
      queryClient.invalidateQueries({ queryKey: ["relationships"] }),
      queryClient.invalidateQueries({ queryKey: ["world-profile"] }),
    ]);
  };

  const handleListKeyDown = (event: ReactKeyboardEvent<HTMLUListElement>) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const rows = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>("button[data-entity-row]"),
    );
    if (rows.length === 0) return;
    const current = rows.findIndex((row) => row === document.activeElement);
    let next = current;
    if (event.key === "Home") next = 0;
    else if (event.key === "End") next = rows.length - 1;
    else if (event.key === "ArrowDown") next = current < 0 ? 0 : (current + 1) % rows.length;
    else if (event.key === "ArrowUp")
      next = current < 0 ? rows.length - 1 : (current - 1 + rows.length) % rows.length;
    event.preventDefault();
    rows[next]?.focus();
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

  const reviewRelationship = useMutation({
    mutationFn: (input: {
      relationshipId: string;
      status: RelationshipReviewStatus;
      note: string | null;
    }) => command("review_relationship", { input }),
    onSuccess: async () => {
      await refresh();
    },
    onError: (error) => {
      toast.error("Could not change the relationship review.", {
        description: errorMessage(error),
      });
    },
  });

  const archiveRelationship = useMutation({
    mutationFn: (relationshipId: string) => command("archive_relationship", { relationshipId }),
    onSuccess: async () => {
      await refresh();
      toast.success("Relationship archived.", {
        description: "Its evidence stays in the project record.",
      });
    },
    onError: (error) => {
      toast.error("Could not archive the relationship.", { description: errorMessage(error) });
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
                    ref={searchRef}
                    id="entity-search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Filter by name or alias"
                    className="h-9 pl-6 text-sm"
                    autoComplete="off"
                    spellCheck={false}
                    aria-describedby="entity-list-hint"
                  />
                </div>
                <p id="entity-list-hint" className="text-[0.7rem] leading-relaxed text-ink-faint">
                  Press / to filter. Arrow keys move between rows.
                </p>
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
                  <ul className="divide-y divide-rule/70" onKeyDown={handleListKeyDown}>
                    {entities.data.map((entity) => (
                      <li key={entity.id}>
                        <button
                          type="button"
                          data-entity-row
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
                          <span className="mt-1 flex items-center justify-between gap-2 font-mono text-micro uppercase tracking-[0.1em] text-ink-faint">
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
                  documents={documents}
                  allEntities={allEntities.data ?? []}
                  onAttachWorldEvidence={setWorldEvidence}
                  relationships={relationships.data}
                  relationshipsPending={relationships.isPending}
                  relationshipsError={
                    relationships.error ? errorMessage(relationships.error) : null
                  }
                  onAddRelationship={() =>
                    setRelationshipTarget({ entityId: detail.data.entity.id })
                  }
                  onEditRelationship={(relationship) =>
                    setRelationshipTarget({
                      entityId: detail.data.entity.id,
                      relationship,
                    })
                  }
                  onReviewRelationship={(relationshipId, status) =>
                    reviewRelationship.mutate({ relationshipId, status, note: null })
                  }
                  reviewingRelationship={reviewRelationship.isPending}
                  onArchiveRelationship={(relationshipId) =>
                    archiveRelationship.mutate(relationshipId)
                  }
                  onAddRelationshipEvidence={setRelationshipEvidence}
                  onRemoveRelationshipEvidence={(relationshipId, evidenceId) => {
                    void command("unlink_relationship_evidence", {
                      relationshipId,
                      evidenceId,
                    })
                      .then(refresh)
                      .catch((error) =>
                        toast.error("Could not remove the evidence.", {
                          description: errorMessage(error),
                        }),
                      );
                  }}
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
          subjectLabel="fact"
          documents={documents}
          onLink={(input) =>
            command("link_fact_evidence", {
              input: { factId: evidenceFact.id, ...input },
            })
          }
          onSaved={async () => {
            await refresh();
            setEvidenceFact(null);
          }}
        />
      ) : null}
      {worldEvidence ? (
        <EvidenceDialog
          open
          onOpenChange={(next) => {
            if (!next) setWorldEvidence(null);
          }}
          subjectLabel="world profile"
          documents={documents}
          onLink={(input) =>
            command("link_world_profile_evidence", {
              input: { profileId: worldEvidence.id, ...input },
            })
          }
          onSaved={async () => {
            await refresh();
            setWorldEvidence(null);
          }}
        />
      ) : null}
      {relationshipEvidence ? (
        <EvidenceDialog
          open
          onOpenChange={(next) => {
            if (!next) setRelationshipEvidence(null);
          }}
          subjectLabel="relationship"
          documents={documents}
          onLink={(input) =>
            command("link_relationship_evidence", {
              input: { relationshipId: relationshipEvidence.id, ...input },
            })
          }
          onSaved={async () => {
            await refresh();
            setRelationshipEvidence(null);
          }}
        />
      ) : null}
      {relationshipTarget ? (
        <RelationshipDialog
          key={relationshipTarget.relationship?.id ?? "new-relationship"}
          open
          onOpenChange={(next) => {
            if (!next) setRelationshipTarget(null);
          }}
          sourceEntityId={relationshipTarget.entityId}
          relationship={relationshipTarget.relationship}
          entities={allEntities.data ?? []}
          onSaved={async () => {
            await refresh();
            setRelationshipTarget(null);
          }}
        />
      ) : null}
    </>
  );
}
