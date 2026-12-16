import type { ReactNode } from "react";
import type { EntityEvidence, NarrativeEvent, Scene, StoryMap } from "@writer-copilot/contracts";
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { SourceOpenHandler } from "@/features/workspace/source-target";
import {
  frameLabel,
  frameKindLabel,
  relationshipEndpointLabel,
  reviewLabel,
  timelineLabel,
  type StoryMapSelection,
} from "@/features/workspace/story-map-model";

function Meta({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="font-mono text-micro uppercase tracking-[0.09em] text-ink-faint">{label}</dt>
      <dd className="mt-0.5 break-words text-meta leading-relaxed text-ink">{children}</dd>
    </div>
  );
}

function StatusPill({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center border border-rule-strong bg-paper px-2 py-0.5 font-mono text-micro uppercase tracking-[0.08em] text-ink-soft">
      {children}
    </span>
  );
}

function SelectionButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full border border-rule bg-paper-raised/60 px-2.5 py-2 text-left text-meta leading-snug text-ink transition-colors hover:border-rule-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion"
    >
      {children}
    </button>
  );
}

function EvidenceList({
  evidence,
  onOpenSource,
}: {
  evidence: EntityEvidence[];
  onOpenSource: SourceOpenHandler;
}) {
  return (
    <section aria-label="Evidence">
      <h4 className="eyebrow text-ink-faint">Evidence · {evidence.length}</h4>
      {evidence.length === 0 ? (
        <p className="mt-1 text-meta text-ink-soft">No evidence linked.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {evidence.map((item) => {
            const usable = item.status === "current" && item.isCurrentRevision;
            return (
              <li key={item.id} className="border border-rule bg-paper-raised/50 px-2.5 py-2">
                <p className="line-clamp-2 text-meta leading-relaxed text-ink">“{item.excerpt}”</p>
                <p className="mt-1 text-meta text-ink-faint">
                  {item.documentTitle} · block {item.blockIndex + 1}
                  {usable ? "" : " · stale source"}
                </p>
                <Button
                  size="sm"
                  variant="quiet"
                  className="mt-1"
                  disabled={!usable}
                  title={usable ? undefined : "The chapter changed since this evidence was saved."}
                  onClick={() =>
                    onOpenSource({
                      documentId: item.documentId,
                      blockIndex: item.blockIndex,
                      excerpt: item.excerpt,
                      revisionId: item.revisionId,
                      charStart: item.charStart,
                      charEnd: item.charEnd,
                    })
                  }
                >
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  Open source
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function EntityDetails({
  map,
  entityId,
  onSelect,
  onOpenEntity,
}: {
  map: StoryMap;
  entityId: string;
  onSelect: (selection: StoryMapSelection) => void;
  onOpenEntity: (entityId: string) => void;
}) {
  const entity = map.entities.find((entry) => entry.id === entityId);
  if (!entity) return <MissingSelection />;
  const connections = map.relationships.filter(
    (relationship) => relationship.source.id === entity.id || relationship.target.id === entity.id,
  );
  return (
    <div className="space-y-4">
      <div>
        <p className="font-mono text-micro uppercase tracking-[0.09em] text-ink-faint">
          Entity · {entity.kind}
        </p>
        <h4
          id="story-map-inspector-heading"
          className="mt-1 break-words font-serif text-lg text-ink"
        >
          {entity.name}
        </h4>
        <p className="mt-1 whitespace-pre-wrap text-meta leading-relaxed text-ink-soft">
          {entity.description.trim() || "No description recorded."}
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-3 border-t border-rule/70 pt-3">
        <Meta label="Facts">
          {entity.factCount} {entity.factCount === 1 ? "fact" : "facts"}
        </Meta>
        <Meta label="Aliases">{entity.aliasCount}</Meta>
      </dl>
      <section aria-label="Entity connections">
        <h4 className="eyebrow text-ink-faint">Connections · {connections.length}</h4>
        {connections.length === 0 ? (
          <p className="mt-1 text-meta text-ink-soft">
            No saved relationships connect this entity.
          </p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {connections.map((relationship) => (
              <li key={relationship.id}>
                <SelectionButton
                  onClick={() => onSelect({ type: "relationship", id: relationship.id })}
                >
                  {relationship.label} · {relationshipEndpointLabel(relationship)}
                </SelectionButton>
              </li>
            ))}
          </ul>
        )}
      </section>
      <Button size="sm" variant="outline" onClick={() => onOpenEntity(entity.id)}>
        Open entity
      </Button>
    </div>
  );
}

function RelationshipDetails({
  map,
  relationshipId,
  onOpenEntity,
  onOpenSource,
}: {
  map: StoryMap;
  relationshipId: string;
  onOpenEntity: (entityId: string) => void;
  onOpenSource: SourceOpenHandler;
}) {
  const relationship = map.relationships.find((entry) => entry.id === relationshipId);
  if (!relationship) return <MissingSelection />;
  return (
    <div className="space-y-4">
      <div>
        <p className="font-mono text-micro uppercase tracking-[0.09em] text-ink-faint">
          Relationship · {relationship.relationKind}
        </p>
        <h4
          id="story-map-inspector-heading"
          className="mt-1 break-words font-serif text-lg text-ink"
        >
          {relationship.label}
        </h4>
        <p className="mt-1 break-words text-meta leading-relaxed text-ink-soft">
          {relationshipEndpointLabel(relationship)}
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-3 border-t border-rule/70 pt-3">
        <Meta label="Frame">{frameKindLabel(relationship.frame)}</Meta>
        <Meta label="Timeline">{relationship.timeline?.trim() || "No timeline"}</Meta>
        <Meta label="Review">{reviewLabel(relationship.reviewStatus)}</Meta>
        <Meta label="Direction">
          {relationship.direction === "symmetric" ? "Symmetric" : "Directed"}
        </Meta>
      </dl>
      <div className="flex flex-wrap gap-1.5">
        <Button size="sm" variant="outline" onClick={() => onOpenEntity(relationship.source.id)}>
          Open {relationship.source.name}
        </Button>
        <Button size="sm" variant="outline" onClick={() => onOpenEntity(relationship.target.id)}>
          Open {relationship.target.name}
        </Button>
      </div>
      <div className="border-t border-rule/70 pt-3">
        <EvidenceList evidence={relationship.evidence} onOpenSource={onOpenSource} />
      </div>
    </div>
  );
}

function SceneDetails({
  map,
  sceneId,
  onSelect,
  onOpenScene,
}: {
  map: StoryMap;
  sceneId: string;
  onSelect: (selection: StoryMapSelection) => void;
  onOpenScene: (sceneId: string, documentId: string) => void;
}) {
  const scene: Scene | undefined = map.scenes.find((entry) => entry.id === sceneId);
  if (!scene) return <MissingSelection />;
  return (
    <div className="space-y-4">
      <div>
        <p className="font-mono text-micro uppercase tracking-[0.09em] text-ink-faint">
          Scene · {scene.documentTitle}
        </p>
        <h4
          id="story-map-inspector-heading"
          className="mt-1 break-words font-serif text-lg text-ink"
        >
          {scene.title}
        </h4>
        <p className="mt-1 whitespace-pre-wrap text-meta leading-relaxed text-ink-soft">
          {scene.summary.trim() || "No summary recorded."}
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-3 border-t border-rule/70 pt-3">
        <Meta label="Frame">{frameLabel(map, scene.frameId)}</Meta>
        <Meta label="Timeline">{timelineLabel(map, scene.timelineId)}</Meta>
        <Meta label="Blocks">
          {scene.startBlock}–{scene.endBlock}
        </Meta>
        <Meta label="Review">{reviewLabel(scene.reviewStatus)}</Meta>
        <Meta label="Story order">{scene.order.storyOrder ?? "Not set"}</Meta>
        <Meta label="Reveal order">{scene.order.revealOrder ?? "Not set"}</Meta>
        <Meta label="Manuscript order">{scene.order.manuscriptOrder ?? "Not set"}</Meta>
        <Meta label="Location">{scene.location?.name ?? "No location"}</Meta>
      </dl>
      {scene.anchorStatus !== "current" ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusPill>
            {scene.anchorStatus === "stale" ? "Stale anchor" : scene.anchorStatus}
          </StatusPill>
        </div>
      ) : null}
      {scene.anchorStatus !== "current" && scene.staleReason ? (
        <p
          role="status"
          className="border border-brass/50 bg-brass/[0.06] px-2.5 py-2 text-meta leading-relaxed text-brass-deep"
        >
          {scene.staleReason}
        </p>
      ) : null}
      <section aria-label="Scene participants">
        <h4 className="eyebrow text-ink-faint">Participants · {scene.participants.length}</h4>
        {scene.participants.length === 0 ? (
          <p className="mt-1 text-meta text-ink-soft">No participants linked.</p>
        ) : (
          <p className="mt-1 text-meta leading-relaxed text-ink-soft">
            {scene.participants.map((participant) => participant.name).join(", ")}
          </p>
        )}
      </section>
      {scene.events.length > 0 ? (
        <section aria-label="Linked events">
          <h4 className="eyebrow text-ink-faint">Events · {scene.events.length}</h4>
          <ul className="mt-2 space-y-1.5">
            {scene.events.map((reference) => (
              <li key={reference.id}>
                <SelectionButton onClick={() => onSelect({ type: "event", id: reference.id })}>
                  {reference.title}
                </SelectionButton>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <Button size="sm" variant="outline" onClick={() => onOpenScene(scene.id, scene.documentId)}>
        Open scene
      </Button>
    </div>
  );
}

function EventDetails({
  map,
  eventId,
  onSelect,
  onOpenEvent,
  onOpenSource,
}: {
  map: StoryMap;
  eventId: string;
  onSelect: (selection: StoryMapSelection) => void;
  onOpenEvent: (eventId: string) => void;
  onOpenSource: SourceOpenHandler;
}) {
  const event: NarrativeEvent | undefined = map.events.find((entry) => entry.id === eventId);
  if (!event) return <MissingSelection />;
  return (
    <div className="space-y-4">
      <div>
        <p className="font-mono text-micro uppercase tracking-[0.09em] text-ink-faint">
          Event{event.timeLabel ? ` · ${event.timeLabel}` : ""}
        </p>
        <h4
          id="story-map-inspector-heading"
          className="mt-1 break-words font-serif text-lg text-ink"
        >
          {event.title}
        </h4>
        <p className="mt-1 whitespace-pre-wrap text-meta leading-relaxed text-ink-soft">
          {event.summary.trim() || "No summary recorded."}
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-3 border-t border-rule/70 pt-3">
        <Meta label="Frame">{frameLabel(map, event.frameId)}</Meta>
        <Meta label="Timeline">{timelineLabel(map, event.timelineId)}</Meta>
        <Meta label="Story order">{event.order.storyOrder ?? "Not set"}</Meta>
        <Meta label="Reveal order">{event.order.revealOrder ?? "Not set"}</Meta>
        <Meta label="Manuscript order">{event.order.manuscriptOrder ?? "Not set"}</Meta>
        <Meta label="Location">{event.location?.name ?? "No location"}</Meta>
        <Meta label="Review">{reviewLabel(event.reviewStatus)}</Meta>
      </dl>
      <section aria-label="Event participants">
        <h4 className="eyebrow text-ink-faint">Participants · {event.participants.length}</h4>
        {event.participants.length === 0 ? (
          <p className="mt-1 text-meta text-ink-soft">No participants linked.</p>
        ) : (
          <p className="mt-1 text-meta leading-relaxed text-ink-soft">
            {event.participants.map((participant) => participant.name).join(", ")}
          </p>
        )}
      </section>
      {event.scenes.length > 0 ? (
        <section aria-label="Linked scenes">
          <h4 className="eyebrow text-ink-faint">Scenes · {event.scenes.length}</h4>
          <ul className="mt-2 space-y-1.5">
            {event.scenes.map((reference) => (
              <li key={reference.id}>
                <SelectionButton onClick={() => onSelect({ type: "scene", id: reference.id })}>
                  {reference.title}
                </SelectionButton>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <div className="border-t border-rule/70 pt-3">
        <EvidenceList evidence={event.evidence} onOpenSource={onOpenSource} />
      </div>
      <Button size="sm" variant="outline" onClick={() => onOpenEvent(event.id)}>
        Open event
      </Button>
    </div>
  );
}

function MissingSelection() {
  return (
    <div>
      <h4 id="story-map-inspector-heading" className="eyebrow text-ink">
        Details
      </h4>
      <p className="mt-1 text-meta leading-relaxed text-ink-soft">
        Select an entity, relationship, scene, or event to inspect its record details and
        connections.
      </p>
    </div>
  );
}

export function StoryMapInspector({
  map,
  selection,
  onSelect,
  onOpenEntity,
  onOpenScene,
  onOpenEvent,
  onOpenSource,
}: {
  map: StoryMap;
  selection: StoryMapSelection | null;
  onSelect: (selection: StoryMapSelection) => void;
  onOpenEntity: (entityId: string) => void;
  onOpenScene: (sceneId: string, documentId: string) => void;
  onOpenEvent: (eventId: string) => void;
  onOpenSource: SourceOpenHandler;
}) {
  return (
    <aside
      aria-labelledby="story-map-inspector-heading"
      className="min-w-0 border border-rule bg-paper/45 p-4 lg:sticky lg:top-0"
    >
      {!selection ? (
        <MissingSelection />
      ) : selection.type === "entity" ? (
        <EntityDetails
          map={map}
          entityId={selection.id}
          onSelect={onSelect}
          onOpenEntity={onOpenEntity}
        />
      ) : selection.type === "relationship" ? (
        <RelationshipDetails
          map={map}
          relationshipId={selection.id}
          onOpenEntity={onOpenEntity}
          onOpenSource={onOpenSource}
        />
      ) : selection.type === "scene" ? (
        <SceneDetails
          map={map}
          sceneId={selection.id}
          onSelect={onSelect}
          onOpenScene={onOpenScene}
        />
      ) : (
        <EventDetails
          map={map}
          eventId={selection.id}
          onSelect={onSelect}
          onOpenEvent={onOpenEvent}
          onOpenSource={onOpenSource}
        />
      )}
    </aside>
  );
}
