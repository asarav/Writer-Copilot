import { useRef, useState } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import type { LocationMap } from "@writer-copilot/contracts";
import { Loader2, Map, RotateCcw, Table2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/errors";
import { useSlashShortcut } from "@/lib/keyboard";
import type { SourceOpenHandler } from "@/features/workspace/source-target";
import {
  EMPTY_LOCATION_MAP_FILTERS,
  LOCATION_MAP_PROFILE_OPTIONS,
  existingRegionLabels,
  filterLocationMap,
  groupLocationsByRegion,
  locationById,
  locationMapFiltersActive,
  regionFilterOptions,
  resolveLocationSelection,
  type LocationMapFilters,
  type LocationMapProfileFilter,
  type LocationMapViewMode,
} from "@/features/workspace/location-map-model";
import { LocationMapSchematic } from "@/features/workspace/location-map-schematic";
import { LocationMapInspector } from "@/features/workspace/location-map-inspector";
import { LocationMapTable } from "@/features/workspace/location-map-table";
import { LocationMapRegionDialog } from "@/features/workspace/location-map-region-dialog";

const selectClass =
  "mt-1 h-9 w-full border border-rule bg-paper-raised px-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion";

export function LocationMapView({
  locationMap,
  onOpenEntity,
  onOpenScene,
  onOpenEvent,
  onOpenSource,
}: {
  locationMap: UseQueryResult<LocationMap>;
  onOpenEntity: (entityId: string | null) => void;
  onOpenScene: (sceneId: string | null, documentId: string | null) => void;
  onOpenEvent: (eventId: string | null) => void;
  onOpenSource: SourceOpenHandler;
}) {
  const [filters, setFilters] = useState<LocationMapFilters>(EMPTY_LOCATION_MAP_FILTERS);
  const [viewMode, setViewMode] = useState<LocationMapViewMode>("schematic");
  const [rawSelection, setRawSelection] = useState<string | null>(null);
  const [dialogLocationId, setDialogLocationId] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useSlashShortcut(true, () => searchRef.current);

  if (locationMap.isPending) {
    return (
      <div className="flex items-center gap-2 py-10 text-sm text-ink-soft">
        <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
        Reading location map…
      </div>
    );
  }

  if (locationMap.isError) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center gap-3 border border-vermilion/40 bg-vermilion/5 px-4 py-3 text-sm text-vermilion"
      >
        <span>Could not load the location map. {errorMessage(locationMap.error)}</span>
        <Button size="sm" variant="outline" onClick={() => void locationMap.refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  if (!locationMap.data) return null;
  const map = locationMap.data;

  if (map.locations.length === 0) {
    return (
      <div className="border border-dashed border-rule px-5 py-9 text-center">
        <Map className="mx-auto h-6 w-6 text-ink-faint" aria-hidden="true" />
        <p className="mt-2 font-serif text-lg text-ink">No locations yet.</p>
        <p className="mx-auto mt-1 max-w-lg text-sm leading-relaxed text-ink-soft">
          Add places in Entities, then give them world profiles with parent locations to see the
          location map. Regions derive from parent locations until you save a region.
        </p>
        <Button size="sm" variant="outline" className="mt-4" onClick={() => onOpenEntity(null)}>
          Open Entities
        </Button>
      </div>
    );
  }

  const selection = resolveLocationSelection(rawSelection, map);
  const selectedLocation = locationById(map, selection);
  const filtered = filterLocationMap(map, filters);
  const groups = groupLocationsByRegion(filtered);
  const allGroups = groupLocationsByRegion(map.locations);
  const regionOptions = regionFilterOptions(map);
  const activeFilters = locationMapFiltersActive(filters);
  const dialogLocation = locationById(map, dialogLocationId);
  const existingRegions = existingRegionLabels(map);

  return (
    <div className="min-w-0">
      <p className="text-meta leading-relaxed text-ink-soft">
        Schematic from parent locations and regions; not real-world geography.
      </p>

      <div className="mt-3 space-y-3">
        <div>
          <label htmlFor="location-map-search" className="eyebrow block text-ink-soft">
            Search locations
          </label>
          <div className="mt-1 flex items-center gap-2">
            <input
              ref={searchRef}
              id="location-map-search"
              type="search"
              value={filters.search}
              onChange={(event) => setFilters({ ...filters, search: event.target.value })}
              placeholder="Search locations, regions, and linked records"
              autoComplete="off"
              className="h-9 min-w-0 max-w-sm flex-1 border border-rule bg-paper-raised px-2 text-sm text-ink placeholder:text-ink-faint focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion"
            />
            <span className="shrink-0 whitespace-nowrap text-meta text-ink-faint">
              Press / to search.
            </span>
          </div>
        </div>
        <div className="grid items-end gap-2 sm:grid-cols-2">
          <label className="text-meta text-ink-soft">
            <span className="eyebrow block text-ink-soft">Region</span>
            <select
              value={filters.region}
              onChange={(event) => setFilters({ ...filters, region: event.target.value })}
              className={selectClass}
            >
              <option value="all">All regions</option>
              {regionOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-meta text-ink-soft">
            <span className="eyebrow block text-ink-soft">Profile / review</span>
            <select
              value={filters.profile}
              onChange={(event) =>
                setFilters({
                  ...filters,
                  profile: event.target.value as LocationMapProfileFilter,
                })
              }
              className={selectClass}
            >
              {LOCATION_MAP_PROFILE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-meta text-ink-soft" aria-live="polite">
          Showing {filtered.length} of {map.locations.length} locations · {groups.length} of{" "}
          {allGroups.length} regions
        </p>
        <div className="flex flex-wrap items-center gap-1">
          {activeFilters && filtered.length > 0 ? (
            <Button
              size="sm"
              variant="quiet"
              onClick={() => setFilters(EMPTY_LOCATION_MAP_FILTERS)}
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reset filters
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="outline"
            aria-pressed={viewMode === "table"}
            onClick={() => setViewMode((value) => (value === "table" ? "schematic" : "table"))}
          >
            <Table2 className="h-3 w-3" aria-hidden="true" />
            {viewMode === "table" ? "Show schematic" : "Table view"}
          </Button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-4 border border-dashed border-rule px-4 py-8 text-center">
          <p className="font-serif text-lg text-ink">No locations match these filters.</p>
          <p className="mt-1 text-sm text-ink-soft">
            Clear the search or filters to see the rest of the location map.
          </p>
          <Button
            size="sm"
            variant="outline"
            className="mt-3"
            onClick={() => setFilters(EMPTY_LOCATION_MAP_FILTERS)}
          >
            Reset filters
          </Button>
        </div>
      ) : (
        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start">
          <div className="min-w-0">
            {viewMode === "table" ? (
              <LocationMapTable
                locations={filtered}
                selectedId={selection}
                onSelect={(entityId) => setRawSelection(entityId)}
              />
            ) : (
              <>
                <LocationMapSchematic
                  groups={groups}
                  allLocations={filtered}
                  selectedId={selection}
                  onSelect={(entityId) => setRawSelection(entityId)}
                />
                <p className="mt-1.5 text-meta text-ink-faint">
                  Use arrow keys to move between locations, then Enter to inspect. Connectors show
                  parent links within one region; cross-region parents are listed in Details and
                  Table view.
                </p>
              </>
            )}
          </div>
          <LocationMapInspector
            map={map}
            location={selectedLocation}
            onSelect={(entityId) => setRawSelection(entityId)}
            onEditRegion={(location) => setDialogLocationId(location.entity.id)}
            onOpenEntity={(entityId) => onOpenEntity(entityId)}
            onOpenScene={(sceneId, documentId) => onOpenScene(sceneId, documentId)}
            onOpenEvent={(eventId) => onOpenEvent(eventId)}
            onOpenSource={onOpenSource}
          />
        </div>
      )}

      {dialogLocation ? (
        <LocationMapRegionDialog
          key={dialogLocation.entity.id}
          open
          onOpenChange={(next) => {
            if (!next) setDialogLocationId(null);
          }}
          location={dialogLocation}
          existingRegions={existingRegions}
          onSaved={async () => {
            await locationMap.refetch();
          }}
        />
      ) : null}
    </div>
  );
}
