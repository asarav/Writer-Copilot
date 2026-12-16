import { describe, expect, it } from "vitest";
import type { LocationMap, LocationMapLocation, WorldProfile } from "@writer-copilot/contracts";
import {
  EMPTY_LOCATION_MAP_FILTERS,
  NO_REGION_VALUE,
  existingRegionLabels,
  filterLocationMap,
  groupLocationsByRegion,
  layoutRegionLocations,
  locationById,
  locationMapFiltersActive,
  locationRegionLabel,
  locationRegionSource,
  profileReviewLabel,
  regionFilterOptions,
  resolveLocationSelection,
} from "@/features/workspace/location-map-model";

function location(
  id: string,
  name: string,
  overrides: Partial<LocationMapLocation> = {},
): LocationMapLocation {
  return {
    entity: { id, name, kind: "location" },
    profile: null,
    parent: null,
    explicitRegion: null,
    effectiveRegion: name,
    depth: 0,
    path: [{ id, name, kind: "location" }],
    children: [],
    organizations: [],
    scenes: [],
    events: [],
    transitions: [],
    ...overrides,
  };
}

function profile(status: WorldProfile["reviewStatus"]): WorldProfile {
  return {
    id: "profile",
    entity: { id: "entity", name: "Entity", kind: "location" },
    kind: "location",
    parent: null,
    seat: null,
    summary: "A summary",
    details: "Some details",
    foundedLabel: null,
    dissolvedLabel: null,
    reviewStatus: status,
    reviewNote: "",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    reviewedAt: null,
    archivedAt: null,
    evidence: [],
  };
}

const coast = location("coast", "The coast", {
  profile: profile("confirmed"),
  children: [{ id: "harbour", name: "The harbour", kind: "location" }],
});
const harbour = location("harbour", "The harbour", {
  profile: profile("unreviewed"),
  parent: { id: "coast", name: "The coast", kind: "location" },
  effectiveRegion: "The coast",
  depth: 1,
  path: [
    { id: "coast", name: "The coast", kind: "location" },
    { id: "harbour", name: "The harbour", kind: "location" },
  ],
  organizations: [{ id: "guild", name: "The guild", kind: "organization" }],
  scenes: [{ id: "scene", title: "The return", documentId: "doc" }],
  events: [{ id: "event", title: "The boat returns" }],
  transitions: [
    {
      id: "transition",
      affectedEntityId: "harbour",
      affectedEntityName: "The harbour",
      affectedEntityKind: "location",
      eventId: "event",
      eventTitle: "The storm",
      frameId: "frame",
      frameLabel: "Objective",
      timelineId: null,
      timelineLabel: null,
      priorState: "Open harbour",
      newState: "Closed harbour",
      timing: "immediate",
      consequenceCategory: "environmental",
      directness: "direct",
      basis: "explicit",
      certainty: "certain",
      validFrom: null,
      validTo: null,
      reviewStatus: "unreviewed",
      reviewNote: "",
      reviewedAt: null,
      archivedAt: null,
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
      evidence: [],
    },
  ],
});
const inland = location("inland", "The inland road", {
  explicitRegion: "The coast",
  effectiveRegion: "The coast",
  depth: 1,
});
const orphan = location("orphan", "The orphan", { effectiveRegion: null });
const map: LocationMap = { locations: [coast, harbour, inland, orphan] };

describe("location map model", () => {
  it("filters by search across locations and linked records", () => {
    expect(
      filterLocationMap(map, { ...EMPTY_LOCATION_MAP_FILTERS, search: "inland" }).map(
        (entry) => entry.entity.name,
      ),
    ).toEqual(["The inland road"]);
    expect(
      filterLocationMap(map, { ...EMPTY_LOCATION_MAP_FILTERS, search: "guild" }).map(
        (entry) => entry.entity.name,
      ),
    ).toEqual(["The harbour"]);
    expect(
      filterLocationMap(map, { ...EMPTY_LOCATION_MAP_FILTERS, search: "boat returns" }).map(
        (entry) => entry.entity.name,
      ),
    ).toEqual(["The harbour"]);
    expect(
      filterLocationMap(map, { ...EMPTY_LOCATION_MAP_FILTERS, search: "closed harbour" }).map(
        (entry) => entry.entity.name,
      ),
    ).toEqual(["The harbour"]);
    expect(
      filterLocationMap(map, { ...EMPTY_LOCATION_MAP_FILTERS, search: "no such place" }),
    ).toEqual([]);
  });

  it("filters by region and profile/review status", () => {
    expect(
      filterLocationMap(map, { ...EMPTY_LOCATION_MAP_FILTERS, region: "The coast" }).map(
        (entry) => entry.entity.name,
      ),
    ).toEqual(["The coast", "The harbour", "The inland road"]);
    expect(
      filterLocationMap(map, { ...EMPTY_LOCATION_MAP_FILTERS, region: NO_REGION_VALUE }).map(
        (entry) => entry.entity.name,
      ),
    ).toEqual(["The orphan"]);
    expect(
      filterLocationMap(map, { ...EMPTY_LOCATION_MAP_FILTERS, profile: "hasProfile" }).map(
        (entry) => entry.entity.name,
      ),
    ).toEqual(["The coast", "The harbour"]);
    expect(
      filterLocationMap(map, { ...EMPTY_LOCATION_MAP_FILTERS, profile: "noProfile" }).map(
        (entry) => entry.entity.name,
      ),
    ).toEqual(["The inland road", "The orphan"]);
    expect(
      filterLocationMap(map, { ...EMPTY_LOCATION_MAP_FILTERS, profile: "confirmed" }).map(
        (entry) => entry.entity.name,
      ),
    ).toEqual(["The coast"]);
    expect(
      filterLocationMap(map, { ...EMPTY_LOCATION_MAP_FILTERS, profile: "unreviewed" }).map(
        (entry) => entry.entity.name,
      ),
    ).toEqual(["The harbour"]);
    expect(locationMapFiltersActive(EMPTY_LOCATION_MAP_FILTERS)).toBe(false);
    expect(locationMapFiltersActive({ ...EMPTY_LOCATION_MAP_FILTERS, search: "x" })).toBe(true);
  });

  it("groups regions alphabetically with No region last and depth order inside", () => {
    const groups = groupLocationsByRegion(map.locations);
    expect(groups.map((group) => group.label)).toEqual(["The coast", "No region"]);
    expect(groups[0]!.locations.map((entry) => entry.entity.name)).toEqual([
      "The coast",
      "The harbour",
      "The inland road",
    ]);
    expect(groups[1]!.locations.map((entry) => entry.entity.name)).toEqual(["The orphan"]);
  });

  it("derives region options, labels, sources, and deterministic layout", () => {
    expect(regionFilterOptions(map)).toEqual([
      { value: "The coast", label: "The coast" },
      { value: NO_REGION_VALUE, label: "No region" },
    ]);
    expect(existingRegionLabels(map)).toEqual(["The coast"]);
    expect(locationRegionLabel(orphan)).toBe("No region");
    expect(locationRegionSource(coast)).toBe("Derived");
    expect(locationRegionSource(inland)).toBe("Yours");
    expect(profileReviewLabel(coast)).toBe("Confirmed");
    expect(profileReviewLabel(orphan)).toBe("No profile");
    expect(resolveLocationSelection("missing", map)).toBeNull();
    expect(resolveLocationSelection("harbour", map)).toBe("harbour");
    expect(locationById(map, "harbour")?.entity.name).toBe("The harbour");
    expect(locationById(map, null)).toBeNull();

    const layouts = layoutRegionLocations([coast, harbour, inland]);
    expect(layouts.map((layout) => layout.location.entity.id)).toEqual([
      "coast",
      "harbour",
      "inland",
    ]);
    expect(layoutRegionLocations([coast, harbour, inland])).toEqual(layouts);
    expect(layoutRegionLocations([])).toEqual([]);
    expect(layoutRegionLocations([coast])).toEqual([{ location: coast, x: 50, y: 50 }]);
  });
});
