import type { FactReviewStatus, LocationMap, LocationMapLocation } from "@writer-copilot/contracts";
import { REVIEW_LABELS } from "@/features/workspace/entity-model";

export type LocationMapViewMode = "schematic" | "table";
export type LocationMapProfileFilter = "all" | "hasProfile" | "noProfile" | FactReviewStatus;

export interface LocationMapFilters {
  search: string;
  region: string;
  profile: LocationMapProfileFilter;
}

export const EMPTY_LOCATION_MAP_FILTERS: LocationMapFilters = {
  search: "",
  region: "all",
  profile: "all",
};

export const NO_REGION_VALUE = "__none__";
export const NO_REGION_LABEL = "No region";

export const LOCATION_MAP_PROFILE_OPTIONS: Array<{
  value: LocationMapProfileFilter;
  label: string;
}> = [
  { value: "all", label: "All profiles" },
  { value: "hasProfile", label: "Has profile" },
  { value: "noProfile", label: "No profile" },
  { value: "unreviewed", label: "Unreviewed" },
  { value: "confirmed", label: "Confirmed" },
  { value: "rejected", label: "Rejected" },
  { value: "deferred", label: "Deferred" },
  { value: "superseded", label: "Superseded" },
];

export function locationRegionLabel(location: LocationMapLocation): string {
  return location.effectiveRegion ?? NO_REGION_LABEL;
}

export function locationRegionSource(location: LocationMapLocation): "Yours" | "Derived" {
  return location.explicitRegion ? "Yours" : "Derived";
}

export function profileReviewLabel(location: LocationMapLocation): string {
  const status = location.profile?.reviewStatus;
  return status ? (REVIEW_LABELS[status] ?? status) : "No profile";
}

export function regionFilterOptions(map: LocationMap): Array<{ value: string; label: string }> {
  const regions = new Set<string>();
  let hasNoRegion = false;
  for (const location of map.locations) {
    if (location.effectiveRegion) regions.add(location.effectiveRegion);
    else hasNoRegion = true;
  }
  const options = [...regions]
    .sort((left, right) => left.localeCompare(right, undefined, { sensitivity: "base" }))
    .map((region) => ({ value: region, label: region }));
  if (hasNoRegion) options.push({ value: NO_REGION_VALUE, label: NO_REGION_LABEL });
  return options;
}

export function existingRegionLabels(map: LocationMap): string[] {
  const labels = new Set<string>();
  for (const location of map.locations) {
    if (location.explicitRegion) labels.add(location.explicitRegion);
    if (location.effectiveRegion) labels.add(location.effectiveRegion);
  }
  return [...labels].sort((left, right) =>
    left.localeCompare(right, undefined, { sensitivity: "base" }),
  );
}

function matchesProfile(location: LocationMapLocation, filter: LocationMapProfileFilter): boolean {
  if (filter === "all") return true;
  if (filter === "hasProfile") return Boolean(location.profile);
  if (filter === "noProfile") return !location.profile;
  return location.profile?.reviewStatus === filter;
}

export function filterLocationMap(
  map: LocationMap,
  filters: LocationMapFilters,
): LocationMapLocation[] {
  const query = filters.search.trim().toLocaleLowerCase();
  return map.locations.filter((location) => {
    if (filters.region !== "all") {
      const regionValue = location.effectiveRegion ?? NO_REGION_VALUE;
      if (regionValue !== filters.region) return false;
    }
    if (!matchesProfile(location, filters.profile)) return false;
    if (!query) return true;
    const haystack = [
      location.entity.name,
      location.effectiveRegion ?? "",
      location.explicitRegion ?? "",
      location.profile?.summary ?? "",
      location.profile?.details ?? "",
      ...location.path.map((entry) => entry.name),
      ...location.children.map((entry) => entry.name),
      ...location.organizations.map((entry) => entry.name),
      ...location.scenes.map((entry) => entry.title),
      ...location.events.map((entry) => entry.title),
      ...location.transitions.map(
        (entry) => `${entry.priorState} ${entry.newState} ${entry.eventTitle}`,
      ),
    ]
      .join(" ")
      .toLocaleLowerCase();
    return haystack.includes(query);
  });
}

export function locationMapFiltersActive(filters: LocationMapFilters): boolean {
  return filters.search.trim().length > 0 || filters.region !== "all" || filters.profile !== "all";
}

export interface LocationMapRegionGroup {
  region: string;
  label: string;
  locations: LocationMapLocation[];
}

export function groupLocationsByRegion(locations: LocationMapLocation[]): LocationMapRegionGroup[] {
  const groups = new Map<string, LocationMapLocation[]>();
  for (const location of locations) {
    const region = location.effectiveRegion ?? NO_REGION_VALUE;
    const list = groups.get(region) ?? [];
    list.push(location);
    groups.set(region, list);
  }
  return [...groups.entries()]
    .map(([region, entries]) => ({
      region,
      label: region === NO_REGION_VALUE ? NO_REGION_LABEL : region,
      locations: [...entries].sort(
        (left, right) =>
          left.depth - right.depth ||
          left.entity.name.localeCompare(right.entity.name) ||
          left.entity.id.localeCompare(right.entity.id),
      ),
    }))
    .sort((left, right) => {
      if (left.region === NO_REGION_VALUE) return 1;
      if (right.region === NO_REGION_VALUE) return -1;
      return left.label.localeCompare(right.label, undefined, { sensitivity: "base" });
    });
}

export interface RegionNodeLayout {
  location: LocationMapLocation;
  x: number;
  y: number;
}

/** Deterministic grid positions within one region group. */
export function layoutRegionLocations(locations: LocationMapLocation[]): RegionNodeLayout[] {
  const count = locations.length;
  if (count === 0) return [];
  if (count === 1) return [{ location: locations[0]!, x: 50, y: 50 }];
  const columns = count <= 4 ? 2 : 3;
  const rows = Math.ceil(count / columns);
  const xStep = 68 / (columns - 1);
  const yStep = rows === 1 ? 0 : 60 / (rows - 1);
  return locations.map((location, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    return {
      location,
      x: 16 + column * xStep,
      y: rows === 1 ? 50 : 20 + row * yStep,
    };
  });
}

export function resolveLocationSelection(
  selectedId: string | null,
  map: LocationMap,
): string | null {
  if (!selectedId) return null;
  return map.locations.some((location) => location.entity.id === selectedId) ? selectedId : null;
}

export function locationById(
  map: LocationMap,
  entityId: string | null,
): LocationMapLocation | null {
  if (!entityId) return null;
  return map.locations.find((location) => location.entity.id === entityId) ?? null;
}
