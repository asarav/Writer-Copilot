import { useState, type FormEvent } from "react";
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
  MapPin,
  Pencil,
  Plus,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type {
  EntityDetail,
  EntityEvidence,
  EntityFact,
  EntityRelationship,
  EntityRelationships,
  EntitySummary,
  FactReviewStatus,
  RelationshipReviewStatus,
  WorldProfile,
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
import {
  KIND_LABELS,
  FRAME_LABELS,
  REVIEW_LABELS,
  VALUE_LABELS,
  RELATIONSHIP_DIRECTION_LABELS,
  RELATIONSHIP_REVIEW_LABELS,
  PROFILE_KIND_LABELS,
} from "@/features/workspace/entity-model";
import { WorldProfileDialog } from "@/features/workspace/entity-dialogs";

export function EntityRecord({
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
  allEntities,
  onAttachWorldEvidence,
  relationships,
  relationshipsPending,
  relationshipsError,
  onAddRelationship,
  onEditRelationship,
  onReviewRelationship,
  reviewingRelationship,
  onArchiveRelationship,
  onAddRelationshipEvidence,
  onRemoveRelationshipEvidence,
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
  allEntities: EntitySummary[];
  onAttachWorldEvidence: (profile: WorldProfile) => void;
  relationships?: EntityRelationships;
  relationshipsPending: boolean;
  relationshipsError: string | null;
  onAddRelationship: () => void;
  onEditRelationship: (relationship: EntityRelationship) => void;
  onReviewRelationship: (relationshipId: string, status: RelationshipReviewStatus) => void;
  reviewingRelationship: boolean;
  onArchiveRelationship: (relationshipId: string) => void;
  onAddRelationshipEvidence: (relationship: EntityRelationship) => void;
  onRemoveRelationshipEvidence: (relationshipId: string, evidenceId: string) => void;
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
          <span className="font-mono text-micro uppercase tracking-[0.1em] text-ink-faint">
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
                    <span className="ml-2 font-mono text-micro uppercase tracking-[0.1em] text-ink-faint">
                      Primary
                    </span>
                  ) : null}
                </p>
                {alias.otherEntities.length > 0 ? (
                  <p className="mt-1 flex items-start gap-1.5 text-meta leading-relaxed text-brass">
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

      <WorldProfileSection
        entity={entity}
        entities={allEntities}
        onAttachEvidence={onAttachWorldEvidence}
        onOpenSource={onOpenSource}
      />

      <section className="border-t border-rule px-6 py-5" aria-labelledby="relationships-heading">
        <div className="flex items-center justify-between gap-3">
          <h3 id="relationships-heading" className="eyebrow text-ink-faint">
            Relationships
          </h3>
          <Button size="sm" variant="outline" onClick={onAddRelationship}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add relationship
          </Button>
        </div>
        {relationshipsPending ? (
          <div className="mt-4 flex items-center gap-2 text-sm text-ink-soft">
            <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
            Reading relationships…
          </div>
        ) : relationshipsError ? (
          <p className="mt-4 text-sm text-vermilion" role="alert">
            {relationshipsError}
          </p>
        ) : !relationships ||
          relationships.outgoing.length +
            relationships.incoming.length +
            relationships.symmetric.length ===
            0 ? (
          <p className="mt-4 border border-dashed border-rule px-4 py-6 text-center text-sm text-ink-soft">
            No relationships yet. Link this entity to another part of the story.
          </p>
        ) : (
          <div className="mt-4 space-y-5">
            <RelationshipGroup
              title="Outgoing"
              items={relationships.outgoing}
              entityId={entity.id}
              reviewing={reviewingRelationship}
              onEdit={onEditRelationship}
              onReview={onReviewRelationship}
              onArchive={onArchiveRelationship}
              onAddEvidence={onAddRelationshipEvidence}
              onRemoveEvidence={onRemoveRelationshipEvidence}
              onOpenSource={onOpenSource}
            />
            <RelationshipGroup
              title="Incoming"
              items={relationships.incoming}
              entityId={entity.id}
              reviewing={reviewingRelationship}
              onEdit={onEditRelationship}
              onReview={onReviewRelationship}
              onArchive={onArchiveRelationship}
              onAddEvidence={onAddRelationshipEvidence}
              onRemoveEvidence={onRemoveRelationshipEvidence}
              onOpenSource={onOpenSource}
            />
            <RelationshipGroup
              title="Mutual"
              items={relationships.symmetric}
              entityId={entity.id}
              reviewing={reviewingRelationship}
              onEdit={onEditRelationship}
              onReview={onReviewRelationship}
              onArchive={onArchiveRelationship}
              onAddEvidence={onAddRelationshipEvidence}
              onRemoveEvidence={onRemoveRelationshipEvidence}
              onOpenSource={onOpenSource}
            />
          </div>
        )}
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

export function RelationshipGroup({
  title,
  items,
  entityId,
  reviewing,
  onEdit,
  onReview,
  onArchive,
  onAddEvidence,
  onRemoveEvidence,
  onOpenSource,
}: {
  title: string;
  items: EntityRelationship[];
  entityId: string;
  reviewing: boolean;
  onEdit: (relationship: EntityRelationship) => void;
  onReview: (relationshipId: string, status: RelationshipReviewStatus) => void;
  onArchive: (relationshipId: string) => void;
  onAddEvidence: (relationship: EntityRelationship) => void;
  onRemoveEvidence: (relationshipId: string, evidenceId: string) => void;
  onOpenSource: (documentId: string, blockIndex: number, excerpt: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div>
      <p className="eyebrow text-ink-faint">
        {title} · {formatNumber(items.length)}
      </p>
      <ul className="mt-2 space-y-3">
        {items.map((relationship) => (
          <RelationshipCard
            key={relationship.id}
            relationship={relationship}
            entityId={entityId}
            reviewing={reviewing}
            onEdit={() => onEdit(relationship)}
            onReview={(status) => onReview(relationship.id, status)}
            onArchive={() => onArchive(relationship.id)}
            onAddEvidence={() => onAddEvidence(relationship)}
            onRemoveEvidence={(evidenceId) => onRemoveEvidence(relationship.id, evidenceId)}
            onOpenSource={onOpenSource}
          />
        ))}
      </ul>
    </div>
  );
}

export function RelationshipCard({
  relationship,
  entityId,
  reviewing,
  onEdit,
  onReview,
  onArchive,
  onAddEvidence,
  onRemoveEvidence,
  onOpenSource,
}: {
  relationship: EntityRelationship;
  entityId: string;
  reviewing: boolean;
  onEdit: () => void;
  onReview: (status: RelationshipReviewStatus) => void;
  onArchive: () => void;
  onAddEvidence: () => void;
  onRemoveEvidence: (evidenceId: string) => void;
  onOpenSource: (documentId: string, blockIndex: number, excerpt: string) => void;
}) {
  const [supersedeOpen, setSupersedeOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const other = relationship.source.id === entityId ? relationship.target : relationship.source;
  const terminal = relationship.reviewStatus === "superseded";
  return (
    <li className="border border-rule bg-paper/45">
      <div className="px-4 py-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="min-w-0 font-serif text-[1.02rem] leading-snug text-ink">
            <span className="text-ink-soft">{relationship.label}</span>{" "}
            <span className="text-ink">{other.name}</span>
          </p>
          <span
            className={cn(
              "shrink-0 border px-2 py-0.5 font-mono text-micro uppercase tracking-[0.1em]",
              relationship.reviewStatus === "confirmed" && "border-moss/40 text-moss",
              relationship.reviewStatus === "rejected" && "border-vermilion/40 text-vermilion",
              relationship.reviewStatus === "deferred" && "border-brass/40 text-brass",
              relationship.reviewStatus === "superseded" && "border-rule-strong text-ink-faint",
              relationship.reviewStatus === "unreviewed" && "border-rule-strong text-ink-soft",
            )}
          >
            {RELATIONSHIP_REVIEW_LABELS[relationship.reviewStatus]}
          </span>
        </div>
        <p className="mt-1 font-mono text-micro uppercase tracking-[0.09em] text-ink-faint">
          {KIND_LABELS[other.kind]} · {relationship.relationKind} ·{" "}
          {RELATIONSHIP_DIRECTION_LABELS[relationship.direction]}
          {relationship.timeline ? ` · ${relationship.timeline}` : ""}
        </p>
        {relationship.inverseLabel ? (
          <p className="mt-1 text-meta text-ink-soft">Reverse label: {relationship.inverseLabel}</p>
        ) : null}
        {relationship.reviewNote ? (
          <p className="mt-2 border-l border-rule-strong pl-2 text-[0.7rem] leading-relaxed text-ink-soft">
            {relationship.reviewNote}
          </p>
        ) : null}
        {terminal ? (
          <p className="mt-2 text-meta leading-relaxed text-ink-faint">
            This relationship is kept as history. It cannot be edited or reviewed again.
          </p>
        ) : null}
        <div className="mt-3 flex flex-wrap items-center gap-1">
          <Button size="sm" variant="ghost" onClick={onEdit} disabled={reviewing || terminal}>
            <Pencil className="h-3 w-3" aria-hidden="true" />
            Edit
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onReview("confirmed")}
            disabled={reviewing || terminal || relationship.reviewStatus === "confirmed"}
          >
            <Check className="h-3 w-3" aria-hidden="true" />
            Confirm
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onReview("rejected")}
            disabled={reviewing || terminal || relationship.reviewStatus === "rejected"}
          >
            <XCircle className="h-3 w-3" aria-hidden="true" />
            Reject
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onReview("deferred")}
            disabled={reviewing || terminal || relationship.reviewStatus === "deferred"}
          >
            <Clock3 className="h-3 w-3" aria-hidden="true" />
            Defer
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setSupersedeOpen(true)}
            disabled={reviewing || terminal}
          >
            <Ban className="h-3 w-3" aria-hidden="true" />
            Supersede
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setArchiveOpen(true)}
            disabled={reviewing}
          >
            <Archive className="h-3 w-3" aria-hidden="true" />
            Archive
          </Button>
        </div>

        <Dialog open={supersedeOpen} onOpenChange={setSupersedeOpen}>
          <DialogContent aria-describedby={`supersede-relationship-description-${relationship.id}`}>
            <DialogHeader>
              <p className="eyebrow text-vermilion">Terminal review</p>
              <DialogTitle>Supersede this relationship?</DialogTitle>
              <DialogDescription id={`supersede-relationship-description-${relationship.id}`}>
                A superseded relationship stays in the record as history. It cannot be edited or
                reviewed again.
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
                Supersede relationship
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={archiveOpen} onOpenChange={setArchiveOpen}>
          <DialogContent aria-describedby={`archive-relationship-description-${relationship.id}`}>
            <DialogHeader>
              <p className="eyebrow text-vermilion">Keep the history</p>
              <DialogTitle>Archive this relationship?</DialogTitle>
              <DialogDescription id={`archive-relationship-description-${relationship.id}`}>
                It leaves the active view. Its evidence and review history stay in the project.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="mt-6">
              <Button variant="ghost" onClick={() => setArchiveOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={() => {
                  setArchiveOpen(false);
                  onArchive();
                }}
              >
                Archive relationship
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <div className="border-t border-rule/70 px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <p className="eyebrow text-ink-faint">
            Evidence · {formatNumber(relationship.evidence.length)}
          </p>
          <Button size="sm" variant="quiet" onClick={onAddEvidence}>
            <Link2 className="h-3 w-3" aria-hidden="true" />
            Attach
          </Button>
        </div>
        {relationship.evidence.length === 0 ? (
          <p className="mt-2 text-[0.7rem] text-ink-faint">No source passage attached.</p>
        ) : (
          <ul className="mt-2 space-y-3">
            {relationship.evidence.map((evidence) => (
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

export function WorldProfileSection({
  entity,
  entities,
  onAttachEvidence,
  onOpenSource,
}: {
  entity: EntitySummary;
  entities: EntitySummary[];
  onAttachEvidence: (profile: WorldProfile) => void;
  onOpenSource: (documentId: string, blockIndex: number, excerpt: string) => void;
}) {
  const queryClient = useQueryClient();
  const supported = entity.kind === "location" || entity.kind === "organization";
  const [editOpen, setEditOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [supersedeOpen, setSupersedeOpen] = useState(false);

  const profile = useQuery({
    queryKey: queryKeys.worldProfile(entity.id),
    queryFn: () => command("get_world_profile", { entityId: entity.id }),
    enabled: supported,
  });

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.worldProfile(entity.id) }),
      queryClient.invalidateQueries({ queryKey: ["world-profile"] }),
      queryClient.invalidateQueries({ queryKey: ["entities"] }),
    ]);
  };

  const review = useMutation({
    mutationFn: (status: FactReviewStatus) =>
      command("review_world_profile", {
        input: { profileId: profile.data?.id ?? "", status, note: null },
      }),
    onSuccess: refresh,
    onError: (error) =>
      toast.error("Could not change the profile review.", { description: errorMessage(error) }),
  });

  const archive = useMutation({
    mutationFn: (profileId: string) => command("archive_world_profile", { profileId }),
    onSuccess: async () => {
      setArchiveOpen(false);
      await refresh();
      toast.success("World profile archived.", {
        description: "Its evidence stays in the project record as history.",
      });
    },
    onError: (error) =>
      toast.error("Could not archive the world profile.", { description: errorMessage(error) }),
  });

  if (!supported) return null;

  const record = profile.data;
  const terminal = record?.reviewStatus === "superseded";

  return (
    <section className="border-t border-rule px-6 py-5" aria-labelledby="world-profile-heading">
      <div className="flex items-center justify-between gap-3">
        <h3 id="world-profile-heading" className="eyebrow flex items-center gap-1.5 text-ink-faint">
          <MapPin className="h-3 w-3" aria-hidden="true" />
          World profile
        </h3>
        {record ? (
          <Button size="sm" variant="ghost" onClick={() => setEditOpen(true)} disabled={terminal}>
            <Pencil className="h-3 w-3" aria-hidden="true" />
            Edit
          </Button>
        ) : (
          <Button size="sm" variant="outline" onClick={() => setEditOpen(true)}>
            <Plus className="h-3 w-3" aria-hidden="true" />
            Create profile
          </Button>
        )}
      </div>

      {profile.isPending ? (
        <div className="mt-4 flex items-center gap-2 text-sm text-ink-soft">
          <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
          Reading the world profile…
        </div>
      ) : profile.isError ? (
        <p className="mt-4 text-sm text-vermilion" role="alert">
          {errorMessage(profile.error)}
        </p>
      ) : !record ? (
        <div className="mt-4 border border-dashed border-rule px-4 py-6 text-center">
          <p className="text-sm text-ink-soft">
            No world profile yet. Record what this {entity.kind} is, where it sits, and when it
            existed.
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="font-mono text-micro uppercase tracking-[0.1em] text-ink-faint">
              {PROFILE_KIND_LABELS[record.kind]}
              {record.parent ? ` · within ${record.parent.name}` : ""}
              {record.seat ? ` · seat ${record.seat.name}` : ""}
            </p>
            <span
              className={cn(
                "shrink-0 border px-2 py-0.5 font-mono text-micro uppercase tracking-[0.1em]",
                record.reviewStatus === "confirmed" && "border-moss/40 text-moss",
                record.reviewStatus === "rejected" && "border-vermilion/40 text-vermilion",
                record.reviewStatus === "deferred" && "border-brass/40 text-brass",
                record.reviewStatus === "superseded" && "border-rule-strong text-ink-faint",
                record.reviewStatus === "unreviewed" && "border-rule-strong text-ink-soft",
              )}
            >
              {REVIEW_LABELS[record.reviewStatus]}
            </span>
          </div>

          <p className="font-serif text-[1.02rem] leading-snug text-ink">
            {record.summary || "No summary yet."}
          </p>
          {record.details ? (
            <p className="whitespace-pre-line text-sm leading-relaxed text-ink-soft">
              {record.details}
            </p>
          ) : null}
          {record.foundedLabel || record.dissolvedLabel ? (
            <p className="text-[0.7rem] leading-relaxed text-ink-faint">
              {record.foundedLabel ? `Founded ${record.foundedLabel}` : "Founded label not set"}
              {" · "}
              {record.dissolvedLabel ? `Dissolved ${record.dissolvedLabel}` : "Not dissolved"}
            </p>
          ) : null}
          {terminal ? (
            <p className="text-meta leading-relaxed text-ink-faint">
              This profile is kept as history. It cannot be edited or reviewed again.
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-1">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => review.mutate("confirmed")}
              disabled={review.isPending || terminal || record.reviewStatus === "confirmed"}
            >
              <Check className="h-3 w-3" aria-hidden="true" />
              Confirm
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => review.mutate("rejected")}
              disabled={review.isPending || terminal || record.reviewStatus === "rejected"}
            >
              <XCircle className="h-3 w-3" aria-hidden="true" />
              Reject
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => review.mutate("deferred")}
              disabled={review.isPending || terminal || record.reviewStatus === "deferred"}
            >
              <Clock3 className="h-3 w-3" aria-hidden="true" />
              Defer
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setSupersedeOpen(true)}
              disabled={review.isPending || terminal}
            >
              <Ban className="h-3 w-3" aria-hidden="true" />
              Supersede
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setArchiveOpen(true)}
              disabled={archive.isPending}
            >
              <Archive className="h-3 w-3" aria-hidden="true" />
              Archive
            </Button>
          </div>

          <div className="border-t border-rule/70 pt-3">
            <div className="flex items-center justify-between gap-2">
              <p className="eyebrow text-ink-faint">
                Evidence · {formatNumber(record.evidence.length)}
              </p>
              <Button size="sm" variant="quiet" onClick={() => onAttachEvidence(record)}>
                <Link2 className="h-3 w-3" aria-hidden="true" />
                Attach
              </Button>
            </div>
            {record.evidence.length === 0 ? (
              <p className="mt-2 text-[0.7rem] text-ink-faint">No source passage attached.</p>
            ) : (
              <ul className="mt-2 space-y-3">
                {record.evidence.map((evidence) => (
                  <EvidenceCard
                    key={evidence.id}
                    evidence={evidence}
                    onRemove={() => {
                      void command("unlink_world_profile_evidence", {
                        profileId: record.id,
                        evidenceId: evidence.id,
                      })
                        .then(refresh)
                        .catch((error) =>
                          toast.error("Could not remove the evidence.", {
                            description: errorMessage(error),
                          }),
                        );
                    }}
                    onOpenSource={onOpenSource}
                  />
                ))}
              </ul>
            )}
          </div>

          <Dialog open={supersedeOpen} onOpenChange={setSupersedeOpen}>
            <DialogContent aria-describedby={`supersede-profile-description-${record.id}`}>
              <DialogHeader>
                <p className="eyebrow text-vermilion">Terminal review</p>
                <DialogTitle>Supersede this world profile?</DialogTitle>
                <DialogDescription id={`supersede-profile-description-${record.id}`}>
                  A superseded profile stays in the record as history. It cannot be edited or
                  reviewed again.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="mt-6">
                <Button variant="ghost" onClick={() => setSupersedeOpen(false)}>
                  Cancel
                </Button>
                <Button
                  onClick={() => {
                    setSupersedeOpen(false);
                    review.mutate("superseded");
                  }}
                >
                  Supersede profile
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Dialog open={archiveOpen} onOpenChange={setArchiveOpen}>
            <DialogContent aria-describedby={`archive-profile-description-${record.id}`}>
              <DialogHeader>
                <p className="eyebrow text-vermilion">Archive record</p>
                <DialogTitle>Archive this world profile?</DialogTitle>
                <DialogDescription id={`archive-profile-description-${record.id}`}>
                  The profile leaves the active record, but its evidence and history stay in the
                  project.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="mt-6">
                <Button variant="ghost" onClick={() => setArchiveOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={() => archive.mutate(record.id)} disabled={archive.isPending}>
                  {archive.isPending ? "Archiving…" : "Archive profile"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      )}

      {editOpen ? (
        <WorldProfileDialog
          key={record?.id ?? `new-${entity.id}`}
          open
          onOpenChange={setEditOpen}
          entity={entity}
          profile={record ?? null}
          entities={entities}
          onSaved={async () => {
            await refresh();
            setEditOpen(false);
          }}
        />
      ) : null}
    </section>
  );
}

export function FactCard({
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
              "shrink-0 border px-2 py-0.5 font-mono text-micro uppercase tracking-[0.1em]",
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
        <p className="mt-1 font-mono text-micro uppercase tracking-[0.09em] text-ink-faint">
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
          <p className="mt-2 text-meta leading-relaxed text-ink-faint">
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

export function EvidenceCard({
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
      <p className="mt-1 font-mono text-micro uppercase tracking-[0.09em] text-ink-faint">
        {evidence.documentTitle} · revision {evidence.revisionNumber} · {evidence.blockId}
      </p>
      {!current ? (
        <p className="mt-1 flex items-start gap-1.5 text-meta leading-relaxed text-brass">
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
          <span className="px-2 py-1 text-meta text-ink-faint">The quoted passage stays here.</span>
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
