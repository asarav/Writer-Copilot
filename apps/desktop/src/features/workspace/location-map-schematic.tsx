import { useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import type { LocationMapLocation } from "@writer-copilot/contracts";
import { MapPin } from "lucide-react";
import {
  layoutRegionLocations,
  locationRegionLabel,
  locationRegionSource,
  profileReviewLabel,
  type LocationMapRegionGroup,
} from "@/features/workspace/location-map-model";

function LocationNodeButton({
  location,
  x,
  y,
  selected,
  tabbable,
  buttonRef,
  onClick,
  onFocus,
  onKeyDown,
}: {
  location: LocationMapLocation;
  x: number;
  y: number;
  selected: boolean;
  tabbable: boolean;
  buttonRef: (node: HTMLButtonElement | null) => void;
  onClick: () => void;
  onFocus: () => void;
  onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      tabIndex={tabbable ? 0 : -1}
      aria-pressed={selected}
      aria-label={`${location.entity.name}, ${locationRegionLabel(location)} region`}
      onClick={onClick}
      onFocus={onFocus}
      onKeyDown={onKeyDown}
      style={{ left: `${x}%`, top: `${y}%` }}
      className={`absolute z-10 w-[8.25rem] max-w-[44%] -translate-x-1/2 -translate-y-1/2 border px-2 py-1.5 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion sm:w-[9.5rem] ${
        selected
          ? "border-vermilion bg-paper text-ink shadow-lift"
          : "border-rule-strong bg-paper-raised text-ink hover:border-ink"
      }`}
    >
      <span className="block font-mono text-micro uppercase tracking-[0.08em] text-ink-faint">
        {locationRegionSource(location)} region
      </span>
      <span className="mt-0.5 block break-words font-serif text-meta leading-tight">
        {location.entity.name}
      </span>
      <span className="mt-0.5 block truncate font-mono text-micro uppercase tracking-[0.06em] text-ink-faint">
        {profileReviewLabel(location)}
      </span>
    </button>
  );
}

export function LocationMapSchematic({
  groups,
  allLocations,
  selectedId,
  onSelect,
}: {
  groups: LocationMapRegionGroup[];
  allLocations: LocationMapLocation[];
  selectedId: string | null;
  onSelect: (entityId: string) => void;
}) {
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const nodeRefs = useRef(new Map<string, HTMLButtonElement>());
  const activeFocusId = allLocations.some((location) => location.entity.id === focusedId)
    ? focusedId
    : allLocations.some((location) => location.entity.id === selectedId)
      ? selectedId
      : (allLocations[0]?.entity.id ?? null);

  const focusNode = (entityId: string) => {
    setFocusedId(entityId);
    nodeRefs.current.get(entityId)?.focus();
  };

  const handleKeyDown = (index: number, event: ReactKeyboardEvent<HTMLButtonElement>) => {
    let next: number;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      next = (index + 1) % allLocations.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      next = (index - 1 + allLocations.length) % allLocations.length;
    } else if (event.key === "Home") {
      next = 0;
    } else if (event.key === "End") {
      next = allLocations.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    const target = allLocations[next];
    if (target) focusNode(target.entity.id);
  };

  return (
    <div className="space-y-4">
      {groups.map((group, groupIndex) => {
        const headingId = `location-region-${groupIndex}`;
        const layouts = layoutRegionLocations(group.locations);
        const positions = new Map(layouts.map((layout) => [layout.location.entity.id, layout]));
        const rows = Math.max(
          1,
          Math.ceil(group.locations.length / (group.locations.length <= 4 ? 2 : 3)),
        );
        const groupIds = new Set(group.locations.map((location) => location.entity.id));
        return (
          <section
            key={group.region}
            aria-labelledby={headingId}
            className="border border-rule bg-paper/40"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule/70 px-3 py-2">
              <h4
                id={headingId}
                className="flex items-center gap-1.5 font-serif text-[1.02rem] text-ink"
              >
                <MapPin className="h-3.5 w-3.5 text-vermilion" aria-hidden="true" />
                {group.label}
              </h4>
              <span className="font-mono text-micro uppercase tracking-[0.08em] text-ink-faint">
                {group.locations.length} {group.locations.length === 1 ? "location" : "locations"}
              </span>
            </div>
            <div
              role="group"
              aria-label={`${group.label} region schematic`}
              className="relative overflow-hidden"
              style={{ height: `${Math.max(190, rows * 112 + 70)}px` }}
            >
              <svg
                className="absolute inset-0 h-full w-full"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                {group.locations.map((location) => {
                  const parentId = location.parent?.id;
                  if (!parentId || !groupIds.has(parentId)) return null;
                  const source = positions.get(parentId);
                  const target = positions.get(location.entity.id);
                  if (!source || !target) return null;
                  return (
                    <line
                      key={`${parentId}-${location.entity.id}`}
                      x1={source.x}
                      y1={source.y}
                      x2={target.x}
                      y2={target.y}
                      stroke="var(--color-rule-strong)"
                      strokeWidth={1.1}
                      strokeOpacity={0.7}
                      vectorEffect="non-scaling-stroke"
                    />
                  );
                })}
              </svg>
              {layouts.map(({ location, x, y }) => {
                const index = allLocations.findIndex(
                  (entry) => entry.entity.id === location.entity.id,
                );
                return (
                  <LocationNodeButton
                    key={location.entity.id}
                    location={location}
                    x={x}
                    y={y}
                    selected={selectedId === location.entity.id}
                    tabbable={activeFocusId === location.entity.id}
                    buttonRef={(node) => {
                      if (node) nodeRefs.current.set(location.entity.id, node);
                      else nodeRefs.current.delete(location.entity.id);
                    }}
                    onClick={() => {
                      setFocusedId(location.entity.id);
                      onSelect(location.entity.id);
                    }}
                    onFocus={() => setFocusedId(location.entity.id)}
                    onKeyDown={(event) => handleKeyDown(index, event)}
                  />
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
