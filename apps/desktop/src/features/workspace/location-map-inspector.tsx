import type { ReactNode } from "react";
import type { EntityEvidence, LocationMap, LocationMapLocation } from "@writer-copilot/contracts";
import { ExternalLink, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { SourceOpenHandler } from "@/features/workspace/source-target";
import {
  locationRegionLabel,
  locationRegionSource,
  profileReviewLabel,
} from "@/features/workspace/location-map-model";

function Meta({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="font-mono text-micro uppercase tracking-[0.09em] text-ink-faint">{label}</dt>
      <dd className="mt-0.5 break-words text-meta leading-relaxed text-ink">{children}</dd>
    </div>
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

function MissingSelection() {
  return (
    <div>
      <h4 id="location-map-inspector-heading" className="eyebrow text-ink">
        Details
      </h4>
      <p className="mt-1 text-meta leading-relaxed text-ink-soft">
        Select a location to inspect its region, profile, seated organizations, scenes, events,
        transitions, and evidence.
      </p>
    </div>
  );
}

function LocationDetails({
  map,
  location,
  onSelect,
  onEditRegion,
  onOpenEntity,
  onOpenScene,
  onOpenEvent,
  onOpenSource,
}: {
  map: LocationMap;
  location: LocationMapLocation;
  onSelect: (entityId: string) => void;
  onEditRegion: (location: LocationMapLocation) => void;
  onOpenEntity: (entityId: string) => void;
  onOpenScene: (sceneId: string, documentId: string) => void;
  onOpenEvent: (eventId: string) => void;
  onOpenSource: SourceOpenHandler;
}) {
  const parent = location.parent;
  const parentEntry = parent
    ? map.locations.find((entry) => entry.entity.id === parent.id)
    : undefined;
  const crossRegionParent =
    parent && parentEntry && locationRegionLabel(parentEntry) !== locationRegionLabel(location);
  const regionSource = locationRegionSource(location);
  const regionSourceDetail =
    regionSource === "Yours"
      ? "Yours"
      : parent
        ? `Derived from ${parent.name}`
        : "Derived from location name";
  const profile = location.profile;

  return (
    <div className="space-y-4">
      <div>
        <p className="font-mono text-micro uppercase tracking-[0.09em] text-ink-faint">
          Location · {locationRegionLabel(location)}
        </p>
        <h4
          id="location-map-inspector-heading"
          className="mt-1 break-words font-serif text-lg text-ink"
        >
          {location.entity.name}
        </h4>
        <p className="mt-1 whitespace-pre-wrap text-meta leading-relaxed text-ink-soft">
          {profile?.summary.trim() || "No world profile summary recorded."}
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-3 border-t border-rule/70 pt-3">
        <Meta label="Region">{locationRegionLabel(location)}</Meta>
        <Meta label="Region source">{regionSourceDetail}</Meta>
        <Meta label="Parent">
          {parent ? (
            <button
              type="button"
              onClick={() => onSelect(parent.id)}
              className="text-left underline decoration-rule-strong underline-offset-2 hover:decoration-vermilion focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion"
            >
              {parent.name}
            </button>
          ) : (
            "No parent"
          )}
        </Meta>
        <Meta label="Profile review">{profileReviewLabel(location)}</Meta>
        {profile?.foundedLabel ? <Meta label="Founded">{profile.foundedLabel}</Meta> : null}
        {profile?.dissolvedLabel ? <Meta label="Dissolved">{profile.dissolvedLabel}</Meta> : null}
      </dl>

      {crossRegionParent ? (
        <p className="border border-brass/50 bg-brass/[0.06] px-2.5 py-2 text-meta leading-relaxed text-brass-deep">
          Cross-region parent: {parent?.name} sits in{" "}
          {parentEntry ? locationRegionLabel(parentEntry) : "another region"}.
        </p>
      ) : null}

      {profile?.details.trim() ? (
        <section aria-label="World profile details">
          <h4 className="eyebrow text-ink-faint">Details</h4>
          <p className="mt-1 whitespace-pre-wrap text-meta leading-relaxed text-ink-soft">
            {profile.details}
          </p>
        </section>
      ) : null}

      <div className="flex flex-wrap gap-1.5">
        <Button size="sm" variant="outline" onClick={() => onEditRegion(location)}>
          <MapPin className="h-3 w-3" aria-hidden="true" />
          Edit region
        </Button>
        <Button size="sm" variant="outline" onClick={() => onOpenEntity(location.entity.id)}>
          Open location
        </Button>
      </div>

      <section aria-label="Child locations">
        <h4 className="eyebrow text-ink-faint">Children · {location.children.length}</h4>
        {location.children.length === 0 ? (
          <p className="mt-1 text-meta text-ink-soft">No active child locations.</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {location.children.map((child) => (
              <li key={child.id}>
                <SelectionButton onClick={() => onSelect(child.id)}>{child.name}</SelectionButton>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Seated organizations">
        <h4 className="eyebrow text-ink-faint">
          Seated organizations · {location.organizations.length}
        </h4>
        {location.organizations.length === 0 ? (
          <p className="mt-1 text-meta text-ink-soft">No active organizations seated here.</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {location.organizations.map((organization) => (
              <li key={organization.id}>
                <SelectionButton onClick={() => onOpenEntity(organization.id)}>
                  {organization.name}
                </SelectionButton>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Scenes at this location">
        <h4 className="eyebrow text-ink-faint">Scenes · {location.scenes.length}</h4>
        {location.scenes.length === 0 ? (
          <p className="mt-1 text-meta text-ink-soft">No active scenes at this location.</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {location.scenes.map((scene) => (
              <li
                key={scene.id}
                className="flex flex-wrap items-center justify-between gap-2 border border-rule bg-paper-raised/50 px-2.5 py-2"
              >
                <span className="min-w-0 break-words text-meta text-ink">{scene.title}</span>
                <Button
                  size="sm"
                  variant="quiet"
                  onClick={() => onOpenScene(scene.id, scene.documentId)}
                >
                  Open scene
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Events at this location">
        <h4 className="eyebrow text-ink-faint">Events · {location.events.length}</h4>
        {location.events.length === 0 ? (
          <p className="mt-1 text-meta text-ink-soft">No active events at this location.</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {location.events.map((event) => (
              <li
                key={event.id}
                className="flex flex-wrap items-center justify-between gap-2 border border-rule bg-paper-raised/50 px-2.5 py-2"
              >
                <span className="min-w-0 break-words text-meta text-ink">{event.title}</span>
                <Button size="sm" variant="quiet" onClick={() => onOpenEvent(event.id)}>
                  Open event
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="World transitions affecting this location">
        <h4 className="eyebrow text-ink-faint">Transitions · {location.transitions.length}</h4>
        {location.transitions.length === 0 ? (
          <p className="mt-1 text-meta text-ink-soft">
            No active transitions affect this location.
          </p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {location.transitions.map((transition) => (
              <li key={transition.id} className="border border-rule bg-paper-raised/50 px-2.5 py-2">
                <p className="break-words text-meta leading-snug text-ink">
                  {transition.priorState} → {transition.newState}
                </p>
                <p className="mt-0.5 text-meta text-ink-faint">
                  {transition.eventTitle || "No event"} · {transition.reviewStatus}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="border-t border-rule/70 pt-3">
        <EvidenceList evidence={profile?.evidence ?? []} onOpenSource={onOpenSource} />
      </div>
    </div>
  );
}

export function LocationMapInspector({
  map,
  location,
  onSelect,
  onEditRegion,
  onOpenEntity,
  onOpenScene,
  onOpenEvent,
  onOpenSource,
}: {
  map: LocationMap;
  location: LocationMapLocation | null;
  onSelect: (entityId: string) => void;
  onEditRegion: (location: LocationMapLocation) => void;
  onOpenEntity: (entityId: string) => void;
  onOpenScene: (sceneId: string, documentId: string) => void;
  onOpenEvent: (eventId: string) => void;
  onOpenSource: SourceOpenHandler;
}) {
  return (
    <aside
      aria-labelledby="location-map-inspector-heading"
      className="min-w-0 border border-rule bg-paper/45 p-4 lg:sticky lg:top-0"
    >
      {!location ? (
        <MissingSelection />
      ) : (
        <LocationDetails
          map={map}
          location={location}
          onSelect={onSelect}
          onEditRegion={onEditRegion}
          onOpenEntity={onOpenEntity}
          onOpenScene={onOpenScene}
          onOpenEvent={onOpenEvent}
          onOpenSource={onOpenSource}
        />
      )}
    </aside>
  );
}
