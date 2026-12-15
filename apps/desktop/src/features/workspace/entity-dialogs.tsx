import { useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import type {
  CommittedBlocks,
  DocumentSummary,
  EntityFact,
  EntityKind,
  EntityRelationship,
  EntitySummary,
  FactFrame,
  FactValueType,
  RelationshipDirection,
  WorldProfile,
} from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { submitOnModEnter } from "@/lib/keyboard";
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
  VALUE_LABELS,
  RELATIONSHIP_DIRECTION_LABELS,
  ENTITY_KINDS,
  FACT_FRAMES,
  VALUE_TYPES,
} from "@/features/workspace/entity-model";

export function WorldProfileDialog({
  open,
  onOpenChange,
  entity,
  profile,
  entities,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entity: EntitySummary;
  profile: WorldProfile | null;
  entities: EntitySummary[];
  onSaved: () => Promise<void>;
}) {
  const [parentId, setParentId] = useState(profile?.parent?.id ?? "");
  const [seatId, setSeatId] = useState(profile?.seat?.id ?? "");
  const [summary, setSummary] = useState(profile?.summary ?? "");
  const [details, setDetails] = useState(profile?.details ?? "");
  const [founded, setFounded] = useState(profile?.foundedLabel ?? "");
  const [dissolved, setDissolved] = useState(profile?.dissolvedLabel ?? "");
  const [error, setError] = useState<string | null>(null);

  const parents = entities.filter(
    (entry) => entry.id !== entity.id && entry.status === "active" && entry.kind === entity.kind,
  );
  const seats = entities.filter((entry) => entry.status === "active" && entry.kind === "location");

  const save = useMutation({
    mutationFn: () => {
      const common = {
        parentEntityId: parentId || null,
        seatEntityId: entity.kind === "organization" ? seatId || null : null,
        summary: summary || null,
        details: details || null,
        foundedLabel: founded || null,
        dissolvedLabel: dissolved || null,
      };
      return profile
        ? command("update_world_profile", { input: { profileId: profile.id, ...common } })
        : command("create_world_profile", { input: { entityId: entity.id, ...common } });
    },
    onSuccess: async () => {
      await onSaved();
    },
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (save.isPending) return;
    setError(null);
    save.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !save.isPending && onOpenChange(next)}>
      <DialogContent aria-describedby="world-profile-dialog-description">
        <DialogHeader>
          <p className="eyebrow text-vermilion">
            {profile ? "Restate the record" : "Static world record"}
          </p>
          <DialogTitle>{profile ? "Edit world profile." : "Write a world profile."}</DialogTitle>
          <DialogDescription id="world-profile-dialog-description">
            {entity.name} is a {entity.kind}. A profile records its place in the world, not its
            changing state.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} onKeyDown={submitOnModEnter} className="mt-6 space-y-4">
          <div>
            <label htmlFor="world-profile-parent" className="eyebrow block text-ink-faint">
              Parent {entity.kind}
            </label>
            <select
              id="world-profile-parent"
              value={parentId}
              onChange={(event) => setParentId(event.target.value)}
              className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
            >
              <option value="">No parent</option>
              {parents.map((parent) => (
                <option key={parent.id} value={parent.id}>
                  {parent.name}
                </option>
              ))}
            </select>
          </div>

          {entity.kind === "organization" ? (
            <div>
              <label htmlFor="world-profile-seat" className="eyebrow block text-ink-faint">
                Seat
              </label>
              <select
                id="world-profile-seat"
                value={seatId}
                onChange={(event) => setSeatId(event.target.value)}
                className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
              >
                <option value="">No seat</option>
                {seats.map((seat) => (
                  <option key={seat.id} value={seat.id}>
                    {seat.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div>
            <label htmlFor="world-profile-summary" className="eyebrow block text-ink-faint">
              Summary
            </label>
            <Input
              id="world-profile-summary"
              value={summary}
              onChange={(event) => setSummary(event.target.value)}
              className="mt-2 h-10 text-sm"
              placeholder="One line that fixes the place in the world"
              maxLength={4000}
            />
          </div>
          <div>
            <label htmlFor="world-profile-details" className="eyebrow block text-ink-faint">
              Details
            </label>
            <textarea
              id="world-profile-details"
              value={details}
              onChange={(event) => setDetails(event.target.value)}
              className="mt-2 min-h-24 w-full border border-rule bg-paper-raised px-3 py-2 font-serif text-sm leading-relaxed text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion"
              placeholder="Custom, geography, purpose, or history you want to keep."
              maxLength={20000}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="world-profile-founded" className="eyebrow block text-ink-faint">
                Founded label
              </label>
              <Input
                id="world-profile-founded"
                value={founded}
                onChange={(event) => setFounded(event.target.value)}
                className="mt-2 h-10 text-sm"
                placeholder="Year 12, or the founding age"
                maxLength={200}
              />
            </div>
            <div>
              <label htmlFor="world-profile-dissolved" className="eyebrow block text-ink-faint">
                Dissolved label
              </label>
              <Input
                id="world-profile-dissolved"
                value={dissolved}
                onChange={(event) => setDissolved(event.target.value)}
                className="mt-2 h-10 text-sm"
                placeholder="Leave empty while it stands"
                maxLength={200}
              />
            </div>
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
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? "Saving…" : profile ? "Save profile" : "Create profile"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function EntityDialog({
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
        <form onSubmit={submit} onKeyDown={submitOnModEnter} className="mt-6 space-y-4">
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

export function FactDialog({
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
        <form onSubmit={submit} onKeyDown={submitOnModEnter} className="mt-6 space-y-4">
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
            <p className="text-meta leading-relaxed text-ink-soft">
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

export function RelationshipDialog({
  open,
  onOpenChange,
  sourceEntityId,
  relationship,
  entities,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sourceEntityId: string;
  relationship?: EntityRelationship;
  entities: EntitySummary[];
  onSaved: () => Promise<void>;
}) {
  const candidates = entities.filter((entity) => entity.id !== sourceEntityId);
  const [targetEntityId, setTargetEntityId] = useState(
    relationship && relationship.target.id !== sourceEntityId
      ? relationship.target.id
      : (relationship?.source.id ?? candidates[0]?.id ?? ""),
  );
  const [direction, setDirection] = useState<RelationshipDirection>(
    relationship?.direction ?? "directed",
  );
  const [relationKind, setRelationKind] = useState(relationship?.relationKind ?? "");
  const [label, setLabel] = useState(relationship?.label ?? "");
  const [inverseLabel, setInverseLabel] = useState(relationship?.inverseLabel ?? "");
  const [frame, setFrame] = useState<FactFrame>(relationship?.frame ?? "objective");
  const [timeline, setTimeline] = useState(relationship?.timeline ?? "");
  const [validFrom, setValidFrom] = useState(relationship?.validFrom ?? "");
  const [validTo, setValidTo] = useState(relationship?.validTo ?? "");
  const [confidence, setConfidence] = useState(relationship?.confidence?.toString() ?? "");
  const [error, setError] = useState<string | null>(null);
  const canSubmit = Boolean(targetEntityId && relationKind.trim() && label.trim());

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        targetEntityId,
        relationKind: relationKind.trim(),
        label: label.trim(),
        inverseLabel: direction === "symmetric" ? null : inverseLabel.trim() || null,
        direction,
        frame,
        timeline: timeline.trim() || null,
        validFrom: validFrom.trim() || null,
        validTo: validTo.trim() || null,
        confidence: confidence.trim() ? Number(confidence) : null,
      };
      return relationship
        ? command("update_relationship", {
            input: { relationshipId: relationship.id, ...payload },
          })
        : command("create_relationship", {
            input: { sourceEntityId, ...payload },
          });
    },
    onSuccess: async () => {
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
      <DialogContent className="max-w-2xl" aria-describedby="relationship-dialog-description">
        <DialogHeader>
          <p className="eyebrow text-vermilion">Story connection</p>
          <DialogTitle>{relationship ? "Edit relationship." : "Add a relationship."}</DialogTitle>
          <DialogDescription id="relationship-dialog-description">
            A relationship is a typed link between two entities. It can be directed or mutual, and
            it keeps its own evidence and review state.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} onKeyDown={submitOnModEnter} className="mt-6 space-y-4">
          <div>
            <label htmlFor="relationship-target" className="eyebrow block text-ink-faint">
              Other entity
            </label>
            <select
              id="relationship-target"
              value={targetEntityId}
              onChange={(event) => setTargetEntityId(event.target.value)}
              className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
            >
              <option value="">Choose an entity</option>
              {candidates.map((entity) => (
                <option key={entity.id} value={entity.id}>
                  {entity.name} · {KIND_LABELS[entity.kind]}
                  {entity.description ? ` · ${entity.description.slice(0, 60)}` : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="relationship-direction" className="eyebrow block text-ink-faint">
                Direction
              </label>
              <select
                id="relationship-direction"
                value={direction}
                onChange={(event) => setDirection(event.target.value as RelationshipDirection)}
                className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
              >
                {(Object.keys(RELATIONSHIP_DIRECTION_LABELS) as RelationshipDirection[]).map(
                  (value) => (
                    <option key={value} value={value}>
                      {RELATIONSHIP_DIRECTION_LABELS[value]}
                    </option>
                  ),
                )}
              </select>
            </div>
            <div>
              <label htmlFor="relationship-kind" className="eyebrow block text-ink-faint">
                Kind
              </label>
              <Input
                id="relationship-kind"
                autoFocus
                value={relationKind}
                onChange={(event) => setRelationKind(event.target.value)}
                placeholder="parent, ally, rival, mentor…"
                maxLength={64}
                className="mt-1"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="relationship-label" className="eyebrow block text-ink-faint">
                Label
              </label>
              <Input
                id="relationship-label"
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                placeholder="parent of, allied with…"
                maxLength={160}
                className="mt-1"
              />
            </div>
            <div>
              <label htmlFor="relationship-inverse" className="eyebrow block text-ink-faint">
                Reverse label (optional)
              </label>
              <Input
                id="relationship-inverse"
                value={inverseLabel}
                onChange={(event) => setInverseLabel(event.target.value)}
                placeholder="child of"
                maxLength={160}
                disabled={direction === "symmetric"}
                className="mt-1"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="relationship-frame" className="eyebrow block text-ink-faint">
                Narrative frame
              </label>
              <select
                id="relationship-frame"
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
              <label htmlFor="relationship-timeline" className="eyebrow block text-ink-faint">
                Timeline
              </label>
              <Input
                id="relationship-timeline"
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
              <label htmlFor="relationship-valid-from" className="eyebrow block text-ink-faint">
                Valid from
              </label>
              <Input
                id="relationship-valid-from"
                value={validFrom}
                onChange={(event) => setValidFrom(event.target.value)}
                maxLength={200}
                className="mt-1"
              />
            </div>
            <div>
              <label htmlFor="relationship-valid-to" className="eyebrow block text-ink-faint">
                Valid to
              </label>
              <Input
                id="relationship-valid-to"
                value={validTo}
                onChange={(event) => setValidTo(event.target.value)}
                maxLength={200}
                className="mt-1"
              />
            </div>
          </div>

          <div>
            <label htmlFor="relationship-confidence" className="eyebrow block text-ink-faint">
              Confidence (optional, 0 to 1)
            </label>
            <Input
              id="relationship-confidence"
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
              {save.isPending ? "Saving…" : relationship ? "Save relationship" : "Add relationship"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function EvidenceDialog({
  open,
  onOpenChange,
  subjectLabel,
  documents,
  onLink,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subjectLabel: string;
  documents: DocumentSummary[];
  onLink: (input: {
    documentId: string;
    revisionId: string;
    blockIndex: number;
    charStart: number | null;
    charEnd: number | null;
  }) => Promise<unknown>;
  onSaved: () => Promise<void>;
}) {
  const [documentId, setDocumentId] = useState(documents[0]?.id ?? "");
  const [blockIndex, setBlockIndex] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const blocks = useQuery({
    queryKey: queryKeys.committedBlocks(documentId, "current"),
    queryFn: () => command("list_committed_blocks", { documentId, revisionId: null }),
    enabled: open && Boolean(documentId),
    staleTime: 0,
  });

  const activeBlockIndex = blockIndex ?? blocks.data?.blocks[0]?.blockIndex ?? null;
  const selectedBlock = blocks.data?.blocks.find((block) => block.blockIndex === activeBlockIndex);

  const save = useMutation({
    mutationFn: (data: CommittedBlocks) => {
      if (activeBlockIndex === null) {
        throw new Error("Choose a source block first.");
      }
      return onLink({
        documentId,
        revisionId: data.revisionId,
        blockIndex: activeBlockIndex,
        charStart: null,
        charEnd: null,
      });
    },
    onSuccess: async () => {
      await onSaved();
    },
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });

  const loadingBlocks = blocks.isPending || blocks.isFetching;
  const canSubmit =
    Boolean(blocks.data) && Boolean(selectedBlock) && !loadingBlocks && !save.isPending;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    setError(null);
    save.mutate(blocks.data!);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !save.isPending && onOpenChange(next)}>
      <DialogContent aria-describedby="evidence-dialog-description">
        <DialogHeader>
          <p className="eyebrow text-vermilion">Source passage</p>
          <DialogTitle>Attach evidence.</DialogTitle>
          <DialogDescription id="evidence-dialog-description">
            Add a committed source block to this {subjectLabel}. Evidence points at a revision, not
            a draft.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} onKeyDown={submitOnModEnter} className="mt-6 space-y-4">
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
                Committed block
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
                <p className="mt-1 font-mono text-micro uppercase tracking-[0.09em] text-ink-faint">
                  Revision {blocks.data.revisionNumber} · {selectedBlock?.blockId ?? "—"}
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
            <Button type="submit" disabled={!canSubmit}>
              {save.isPending ? "Attaching…" : "Attach evidence"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
