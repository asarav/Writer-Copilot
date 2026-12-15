import { useState } from "react";
import { AlertTriangle, Archive, ExternalLink, Link2, Pencil, X } from "lucide-react";
import { toast } from "sonner";
import type {
  DocumentSummary,
  EntityEvidence,
  EntitySummary,
  FactReviewStatus,
  NarrativeEvent,
  NarrativeFrame,
  NarrativeTimeline,
  Scene,
} from "@writer-copilot/contracts";
import { command } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { Button } from "@/components/ui/button";
import {
  ConfirmDialog,
  Meta,
  ReviewButtons,
  SectionHeading,
  StatusBadge,
} from "@/features/workspace/scene-event-shared";
import { orderText } from "@/features/workspace/scene-event-model";
import type { SourceOpenHandler } from "@/features/workspace/source-target";
import { EventWorldConsequencesSection } from "@/features/workspace/world-transitions-section";
import { SocialResponsesSection } from "@/features/workspace/social-responses-section";

export function SceneRecord({
  scene,
  documentsById,
  frames,
  timelines,
  onEdit,
  onReview,
  reviewing,
  onArchive,
  onRemoveParticipant,
  onOpenSource,
}: {
  scene: Scene;
  documentsById: Map<string, DocumentSummary>;
  frames: NarrativeFrame[];
  timelines: NarrativeTimeline[];
  onEdit: () => void;
  onReview: (status: FactReviewStatus) => void;
  reviewing: boolean;
  onArchive: () => void;
  onRemoveParticipant: (entityId: string) => void;
  onOpenSource: SourceOpenHandler;
}) {
  const [supersedeOpen, setSupersedeOpen] = useState(false);
  const frame = frames.find((entry) => entry.id === scene.frameId);
  const timeline = timelines.find((entry) => entry.id === scene.timelineId);
  const locked = scene.reviewStatus === "superseded";
  return (
    <article className="px-6 py-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow text-vermilion">Scene</p>
          <h3 className="mt-1 font-serif text-[1.8rem] leading-tight text-ink">{scene.title}</h3>
          <p className="mt-1 font-mono text-micro uppercase tracking-[0.11em] text-ink">
            {documentsById.get(scene.documentId)?.title ?? scene.documentTitle} · revision{" "}
            {scene.revisionNumber} · blocks {scene.startBlock}–{scene.endBlock}
          </p>
        </div>
        <StatusBadge status={scene.reviewStatus} />
      </header>

      {scene.anchorStatus === "stale" ? (
        <div className="mt-4 border-l-2 border-brass bg-brass/[0.06] px-3 py-2 text-sm text-brass-deep">
          <p className="flex items-center gap-1.5 font-medium">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            Stale source anchor
          </p>
          <p className="mt-1 text-[0.75rem] leading-relaxed">
            {scene.staleReason ?? "The source changed."} This scene is not re-anchored silently.
          </p>
        </div>
      ) : null}

      {scene.summary ? (
        <p className="mt-4 font-serif text-[0.98rem] leading-relaxed text-ink">{scene.summary}</p>
      ) : (
        <p className="mt-4 text-sm italic text-ink">No summary yet.</p>
      )}

      <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-y border-rule/70 py-4 text-sm">
        <Meta label="Frame" value={frame?.label ?? "Unknown frame"} />
        <Meta label="Timeline" value={timeline?.label ?? "Unplaced"} />
        <Meta label="Location" value={scene.location?.name ?? "None"} />
        <Meta
          label="Order"
          value={`Story ${orderText(scene.order.storyOrder)} · Reveal ${orderText(
            scene.order.revealOrder,
          )} · Manuscript ${orderText(scene.order.manuscriptOrder)}`}
        />
      </dl>

      <SectionHeading
        label={`Participants · ${scene.participants.length}`}
        action={
          <span className="font-mono text-micro uppercase tracking-[0.09em] text-ink">
            Edit to change
          </span>
        }
      />
      {scene.participants.length === 0 ? (
        <p className="mt-2 text-[0.75rem] text-ink">No participants linked.</p>
      ) : (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {scene.participants.map((entity) => (
            <li key={entity.id}>
              <span className="inline-flex items-center gap-1 border border-rule bg-paper-raised px-2 py-1 text-[0.72rem] text-ink">
                {entity.name}
                {!locked ? (
                  <button
                    type="button"
                    onClick={() => onRemoveParticipant(entity.id)}
                    className="text-ink hover:text-vermilion focus-visible:outline-vermilion"
                    aria-label={`Remove ${entity.name} from this scene`}
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      )}

      <SectionHeading label={`Events · ${scene.events.length}`} />
      {scene.events.length === 0 ? (
        <p className="mt-2 text-[0.75rem] text-ink">No events link to this scene.</p>
      ) : (
        <ul className="mt-2 space-y-1.5">
          {scene.events.map((event) => (
            <li
              key={event.id}
              className="border-l-2 border-rule-strong pl-2 font-serif text-sm text-ink"
            >
              {event.title}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-1 border-t border-rule/70 pt-4">
        {scene.anchorStatus === "current" ? (
          <Button
            size="sm"
            variant="quiet"
            onClick={() =>
              onOpenSource({
                documentId: scene.documentId,
                blockIndex: scene.startBlock,
                excerpt: scene.title,
              })
            }
          >
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
            Open source
          </Button>
        ) : null}
        {!locked ? (
          <>
            <Button size="sm" variant="quiet" onClick={onEdit}>
              <Pencil className="h-3 w-3" aria-hidden="true" />
              Edit
            </Button>
            <ReviewButtons
              status={scene.reviewStatus}
              busy={reviewing}
              onReview={onReview}
              onSupersede={() => setSupersedeOpen(true)}
            />
          </>
        ) : (
          <p className="px-2 py-1 text-meta text-ink">Superseded scenes are read-only.</p>
        )}
        <Button
          size="sm"
          variant="quiet"
          className="ml-auto text-vermilion"
          onClick={onArchive}
          disabled={locked}
        >
          <Archive className="h-3 w-3" aria-hidden="true" />
          Archive
        </Button>
      </div>

      <ConfirmDialog
        open={supersedeOpen}
        onOpenChange={setSupersedeOpen}
        title="Supersede this scene?"
        description="Superseded is terminal. The scene stays as history and cannot be edited or reviewed again."
        actionLabel="Supersede"
        busy={reviewing}
        onConfirm={() => {
          setSupersedeOpen(false);
          onReview("superseded");
        }}
      />
    </article>
  );
}

export function EventRecord({
  event,
  frames,
  timelines,
  sceneOptions,
  entities,
  documents,
  onEdit,
  onReview,
  reviewing,
  onArchive,
  onAttachEvidence,
  onRemoveEvidence,
  onRemoveScene,
  onRemoveParticipant,
  onRefresh,
  onOpenSource,
}: {
  event: NarrativeEvent;
  frames: NarrativeFrame[];
  timelines: NarrativeTimeline[];
  sceneOptions: Scene[];
  entities: EntitySummary[];
  documents: DocumentSummary[];
  onEdit: () => void;
  onReview: (status: FactReviewStatus) => void;
  reviewing: boolean;
  onArchive: () => void;
  onAttachEvidence: () => void;
  onRemoveEvidence: (evidenceId: string) => void;
  onRemoveScene: (sceneId: string) => void;
  onRemoveParticipant: (entityId: string) => void;
  onRefresh: () => Promise<void>;
  onOpenSource: SourceOpenHandler;
}) {
  const [supersedeOpen, setSupersedeOpen] = useState(false);
  const [sceneToAdd, setSceneToAdd] = useState("");
  const [participantToAdd, setParticipantToAdd] = useState("");
  const [linkBusy, setLinkBusy] = useState(false);
  const frame = frames.find((entry) => entry.id === event.frameId);
  const timeline = timelines.find((entry) => entry.id === event.timelineId);
  const locked = event.reviewStatus === "superseded";
  const availableScenes = sceneOptions.filter(
    (scene) => !event.scenes.some((linked) => linked.id === scene.id),
  );
  const availableParticipants = entities.filter(
    (entity) => !event.participants.some((linked) => linked.id === entity.id),
  );

  const addScene = async () => {
    if (!sceneToAdd || linkBusy) return;
    setLinkBusy(true);
    try {
      await command("link_event_scene", { input: { eventId: event.id, sceneId: sceneToAdd } });
      setSceneToAdd("");
      await onRefresh();
    } catch (error) {
      toast.error("Could not link the scene.", { description: errorMessage(error) });
    } finally {
      setLinkBusy(false);
    }
  };

  return (
    <article className="px-6 py-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow text-vermilion">Event</p>
          <h3 className="mt-1 font-serif text-[1.8rem] leading-tight text-ink">{event.title}</h3>
          <p className="mt-1 font-mono text-micro uppercase tracking-[0.11em] text-ink">
            {event.timeLabel ?? "No time label"}
            {event.validFrom || event.validTo
              ? ` · ${event.validFrom ?? "…"} to ${event.validTo ?? "…"}`
              : ""}
          </p>
        </div>
        <StatusBadge status={event.reviewStatus} />
      </header>

      {event.summary ? (
        <p className="mt-4 font-serif text-[0.98rem] leading-relaxed text-ink">{event.summary}</p>
      ) : (
        <p className="mt-4 text-sm italic text-ink">No summary yet.</p>
      )}

      <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-y border-rule/70 py-4 text-sm">
        <Meta label="Frame" value={frame?.label ?? "Unknown frame"} />
        <Meta label="Timeline" value={timeline?.label ?? "Unplaced"} />
        <Meta label="Location" value={event.location?.name ?? "None"} />
        <Meta
          label="Order"
          value={`Story ${orderText(event.order.storyOrder)} · Reveal ${orderText(
            event.order.revealOrder,
          )} · Manuscript ${orderText(event.order.manuscriptOrder)}`}
        />
      </dl>

      <SectionHeading label={`Scenes · ${event.scenes.length}`} />
      {event.scenes.length === 0 ? (
        <p className="mt-2 text-[0.75rem] text-ink">No scenes linked.</p>
      ) : (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {event.scenes.map((scene) => (
            <li key={scene.id}>
              <span className="inline-flex items-center gap-1 border border-rule bg-paper-raised px-2 py-1 text-[0.72rem] text-ink">
                {scene.title}
                {!locked ? (
                  <button
                    type="button"
                    onClick={() => onRemoveScene(scene.id)}
                    className="text-ink hover:text-vermilion focus-visible:outline-vermilion"
                    aria-label={`Remove ${scene.title} from this event`}
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      )}
      {!locked && availableScenes.length > 0 ? (
        <div className="mt-2 flex items-end gap-2">
          <label htmlFor="event-scene-add" className="sr-only">
            Add a scene
          </label>
          <select
            id="event-scene-add"
            value={sceneToAdd}
            onChange={(input) => setSceneToAdd(input.target.value)}
            className="h-9 min-w-0 flex-1 border border-rule bg-paper-raised px-2 text-xs text-ink"
          >
            <option value="">Choose a scene</option>
            {availableScenes.map((scene) => (
              <option key={scene.id} value={scene.id}>
                {scene.title}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            variant="quiet"
            onClick={() => void addScene()}
            disabled={!sceneToAdd || linkBusy}
          >
            <Link2 className="h-3 w-3" aria-hidden="true" />
            Link
          </Button>
        </div>
      ) : null}

      <SectionHeading label={`Participants · ${event.participants.length}`} />
      {event.participants.length === 0 ? (
        <p className="mt-2 text-[0.75rem] text-ink">No participants linked.</p>
      ) : (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {event.participants.map((entity) => (
            <li key={entity.id}>
              <span className="inline-flex items-center gap-1 border border-rule bg-paper-raised px-2 py-1 text-[0.72rem] text-ink">
                {entity.name}
                {!locked ? (
                  <button
                    type="button"
                    onClick={() => onRemoveParticipant(entity.id)}
                    className="text-ink hover:text-vermilion focus-visible:outline-vermilion"
                    aria-label={`Remove ${entity.name} from this event`}
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      )}
      {!locked && availableParticipants.length > 0 ? (
        <div className="mt-2 flex items-end gap-2">
          <label htmlFor="event-participant-add" className="sr-only">
            Add a participant
          </label>
          <select
            id="event-participant-add"
            value={participantToAdd}
            onChange={(input) => setParticipantToAdd(input.target.value)}
            className="h-9 min-w-0 flex-1 border border-rule bg-paper-raised px-2 text-xs text-ink"
          >
            <option value="">Choose an entity</option>
            {availableParticipants.map((entity) => (
              <option key={entity.id} value={entity.id}>
                {entity.name}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            variant="quiet"
            disabled={!participantToAdd || linkBusy}
            onClick={() => {
              if (!participantToAdd) return;
              setLinkBusy(true);
              void command("link_event_participant", {
                input: { eventId: event.id, entityId: participantToAdd },
              })
                .then(async () => {
                  setParticipantToAdd("");
                  await onRefresh();
                })
                .catch((error) =>
                  toast.error("Could not link the participant.", {
                    description: errorMessage(error),
                  }),
                )
                .finally(() => setLinkBusy(false));
            }}
          >
            <Link2 className="h-3 w-3" aria-hidden="true" />
            Link
          </Button>
        </div>
      ) : null}

      <div className="mt-5 border-t border-rule/70 pt-4">
        <div className="flex items-center justify-between gap-2">
          <p className="eyebrow text-ink">Evidence · {event.evidence.length}</p>
          {!locked ? (
            <Button size="sm" variant="quiet" onClick={onAttachEvidence}>
              <Link2 className="h-3 w-3" aria-hidden="true" />
              Attach
            </Button>
          ) : null}
        </div>
        {event.evidence.length === 0 ? (
          <p className="mt-2 text-[0.75rem] text-ink">No source passage attached.</p>
        ) : (
          <ul className="mt-2 space-y-3">
            {event.evidence.map((evidence) => (
              <EventEvidenceCard
                key={evidence.id}
                evidence={evidence}
                locked={locked}
                onRemove={() => onRemoveEvidence(evidence.id)}
                onOpenSource={onOpenSource}
              />
            ))}
          </ul>
        )}
      </div>

      <EventWorldConsequencesSection
        event={event}
        documents={documents}
        onOpenSource={onOpenSource}
      />
      <SocialResponsesSection
        mode="event"
        event={event}
        documents={documents}
        onOpenSource={onOpenSource}
      />

      <div className="mt-5 flex flex-wrap items-center gap-1 border-t border-rule/70 pt-4">
        {!locked ? (
          <>
            <Button size="sm" variant="quiet" onClick={onEdit}>
              <Pencil className="h-3 w-3" aria-hidden="true" />
              Edit
            </Button>
            <ReviewButtons
              status={event.reviewStatus}
              busy={reviewing}
              onReview={onReview}
              onSupersede={() => setSupersedeOpen(true)}
            />
          </>
        ) : (
          <p className="px-2 py-1 text-meta text-ink">Superseded events are read-only.</p>
        )}
        <Button size="sm" variant="quiet" className="ml-auto text-vermilion" onClick={onArchive}>
          <Archive className="h-3 w-3" aria-hidden="true" />
          Archive
        </Button>
      </div>

      <ConfirmDialog
        open={supersedeOpen}
        onOpenChange={setSupersedeOpen}
        title="Supersede this event?"
        description="Superseded is terminal. The event stays as history and cannot be edited or reviewed again."
        actionLabel="Supersede"
        busy={reviewing}
        onConfirm={() => {
          setSupersedeOpen(false);
          onReview("superseded");
        }}
      />
    </article>
  );
}

export function EventEvidenceCard({
  evidence,
  locked,
  onRemove,
  onOpenSource,
}: {
  evidence: EntityEvidence;
  locked: boolean;
  onRemove: () => void;
  onOpenSource: SourceOpenHandler;
}) {
  const current = evidence.status === "current" && evidence.isCurrentRevision;
  return (
    <li className="border-l-2 border-rule-strong pl-3">
      <blockquote className="font-serif text-[0.86rem] leading-relaxed text-ink">
        “{evidence.excerpt}”
      </blockquote>
      <p className="mt-1 font-mono text-micro uppercase tracking-[0.09em] text-ink">
        {evidence.documentTitle} · revision {evidence.revisionNumber} · {evidence.blockId}
      </p>
      {!current ? (
        <p className="mt-1 flex items-start gap-1.5 text-meta leading-relaxed text-brass-deep">
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
          Stale anchor. {evidence.staleReason ?? "The source changed."}
        </p>
      ) : null}
      <div className="mt-1 flex flex-wrap items-center gap-1">
        {current ? (
          <Button
            size="sm"
            variant="quiet"
            onClick={() =>
              onOpenSource({
                documentId: evidence.documentId,
                blockIndex: evidence.blockIndex,
                excerpt: evidence.excerpt,
              })
            }
            aria-label={`Open source for ${evidence.documentTitle}`}
          >
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
            Open source
          </Button>
        ) : (
          <span className="px-2 py-1 text-meta text-ink">The quoted passage stays here.</span>
        )}
        {!locked ? (
          <Button
            size="icon-sm"
            variant="quiet"
            onClick={onRemove}
            aria-label={`Remove evidence from ${evidence.documentTitle}`}
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </Button>
        ) : null}
      </div>
    </li>
  );
}
