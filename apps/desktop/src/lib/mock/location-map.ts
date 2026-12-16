import type {
  DocumentSummary,
  EntityKind,
  EntityReference,
  EventReference,
  FactReviewStatus,
  LocationMap,
  LocationMapLocation,
  LocationMapPlacement,
  LocationMapSceneReference,
  RevisionSummary,
  SaveLocationMapPlacementInput,
  WorldProfile,
  WorldProfileKind,
} from "@writer-copilot/contracts";
import { IpcError } from "@/lib/errors";
import { hashContent, newId, now, type MockRecordEvidence } from "@/lib/mock/records";
import { STORY_GRAPH_IDS } from "@/lib/mock/story-graph";
import { listMockWorldTransitions, type MockWorldTransition } from "@/lib/mock/world-transitions";

export interface MockLocationMapPlacement {
  entityId: string;
  regionLabel: string;
  createdAt: string;
  updatedAt: string;
}

export interface MockLocationMapProfile {
  id: string;
  entityId: string;
  kind: WorldProfileKind;
  parentEntityId: string | null;
  seatEntityId: string | null;
  summary: string;
  details: string;
  foundedLabel: string | null;
  dissolvedLabel: string | null;
  reviewStatus: FactReviewStatus;
  reviewNote: string;
  createdAt: string;
  updatedAt: string;
  reviewedAt: string | null;
  archivedAt: string | null;
  evidence: MockRecordEvidence[];
}

interface LocationMapEntity {
  id: string;
  kind: EntityKind;
  name: string;
  description: string;
  status: "active" | "archived";
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
  aliases: Array<{
    id: string;
    entityId: string;
    name: string;
    isPrimary: boolean;
    createdAt: string;
  }>;
  facts: unknown[];
}

export interface LocationMapProject {
  name: string;
  path?: string;
  createdAt: string;
  updatedAt: string;
  databaseSchemaVersion?: number;
  entities: LocationMapEntity[];
  worldProfiles: MockLocationMapProfile[];
  scenes: Array<{
    id: string;
    title: string;
    documentId: string;
    locationEntityId: string | null;
    archivedAt: string | null;
  }>;
  events: Array<{
    id: string;
    title: string;
    locationEntityId: string | null;
    archivedAt: string | null;
  }>;
  worldTransitions: MockWorldTransition[];
  locationMapPlacements?: MockLocationMapPlacement[];
  documents: DocumentSummary[];
  revisions: Record<string, RevisionSummary[]>;
  revisionContent: Record<string, string>;
  narrativeFrames: Array<{ id: string; label: string; archivedAt: string | null }>;
  narrativeTimelines: Array<{ id: string; label: string; archivedAt: string | null }>;
}

export const LOCATION_MAP_IDS = {
  saltmereProfile: "14000000-0000-7000-8000-000000000501",
  officeProfile: "14000000-0000-7000-8000-000000000502",
  inlandRoadProfile: "14000000-0000-7000-8000-000000000503",
  saltmereEvidence: "14000000-0000-7000-8000-000000000511",
} as const;

const MAX_REGION_CHARS = 80;

function hasDisallowedControl(text: string): boolean {
  return [...text].some((character) => {
    const code = character.codePointAt(0) ?? 0;
    return (code < 32 && code !== 9 && code !== 10 && code !== 13) || (code >= 127 && code <= 159);
  });
}

function regionLabel(value: string): string {
  const label = value.trim().split(/\s+/).join(" ");
  if (!label) {
    throw new IpcError("validation_error", "Enter a region name before saving.");
  }
  if ([...label].length > MAX_REGION_CHARS) {
    throw new IpcError(
      "validation_error",
      `Region names must be ${MAX_REGION_CHARS} characters or fewer.`,
    );
  }
  if (hasDisallowedControl(label)) {
    throw new IpcError("validation_error", "Region names must not contain control characters.");
  }
  return label;
}

function activeLocation(project: LocationMapProject, entityId: string): LocationMapEntity {
  const entity = project.entities.find((entry) => entry.id === entityId);
  if (!entity) {
    throw new IpcError("validation_error", "That location no longer exists in this project.");
  }
  if (entity.status !== "active" || entity.kind !== "location") {
    throw new IpcError("validation_error", "Choose an active location from this project.");
  }
  return entity;
}

function entityReference(entity: LocationMapEntity): EntityReference {
  return { id: entity.id, name: entity.name, kind: entity.kind };
}

interface ResolvedRegion {
  effective: string | null;
  depth: number;
  path: EntityReference[];
}

function resolveRegion(
  entityId: string,
  names: Map<string, string>,
  placements: Map<string, string>,
  parents: Map<string, string | null>,
  resolved: Map<string, ResolvedRegion>,
  visiting: Set<string>,
): ResolvedRegion {
  const existing = resolved.get(entityId);
  if (existing) return existing;
  const name = names.get(entityId) ?? "";
  const parentId = parents.get(entityId) ?? null;
  let effective: string | null;
  let depth: number;
  let path: EntityReference[];
  if (parentId && !visiting.has(parentId)) {
    visiting.add(entityId);
    const parent = resolveRegion(parentId, names, placements, parents, resolved, visiting);
    visiting.delete(entityId);
    effective = placements.get(entityId) ?? parent.effective;
    depth = parent.depth + 1;
    path = [...parent.path];
  } else {
    effective = placements.get(entityId) ?? name;
    depth = 0;
    path = [];
  }
  path.push({ id: entityId, name, kind: "location" });
  const result = { effective, depth, path };
  resolved.set(entityId, result);
  return result;
}

export function getMockLocationMap(
  project: LocationMapProject,
  buildProfile: (profile: MockLocationMapProfile) => WorldProfile,
  buildEvidence: (evidence: MockRecordEvidence) => WorldProfile["evidence"][number],
): LocationMap {
  const activeLocations = project.entities
    .filter((entry) => entry.kind === "location" && entry.status === "active")
    .sort((left, right) => left.name.localeCompare(right.name) || left.id.localeCompare(right.id));
  const activeIds = new Set(activeLocations.map((entry) => entry.id));
  const names = new Map(activeLocations.map((entry) => [entry.id, entry.name]));
  const placements = new Map(
    (project.locationMapPlacements ?? []).map((entry) => [entry.entityId, entry.regionLabel]),
  );
  const profiles = new Map(
    project.worldProfiles
      .filter((entry) => !entry.archivedAt && activeIds.has(entry.entityId))
      .map((entry) => [entry.entityId, entry]),
  );
  const parents = new Map<string, string | null>();
  for (const location of activeLocations) {
    const parentId = profiles.get(location.id)?.parentEntityId ?? null;
    parents.set(location.id, parentId && activeIds.has(parentId) ? parentId : null);
  }
  const resolved = new Map<string, ResolvedRegion>();
  for (const location of activeLocations) {
    resolveRegion(location.id, names, placements, parents, resolved, new Set());
  }
  const children = new Map<string, EntityReference[]>();
  for (const location of activeLocations) {
    const parentId = parents.get(location.id);
    if (!parentId) continue;
    const list = children.get(parentId) ?? [];
    list.push(entityReference(location));
    children.set(parentId, list);
  }
  for (const list of children.values()) {
    list.sort(
      (left, right) => left.name.localeCompare(right.name) || left.id.localeCompare(right.id),
    );
  }
  const activeScenes = project.scenes.filter((scene) => !scene.archivedAt);
  const activeEvents = project.events.filter((event) => !event.archivedAt);

  const locations: LocationMapLocation[] = activeLocations.map((location) => {
    const profile = profiles.get(location.id);
    const parentId = parents.get(location.id) ?? null;
    const parentEntity = parentId
      ? activeLocations.find((entry) => entry.id === parentId)
      : undefined;
    const region = resolved.get(location.id)!;
    const organizations = project.entities
      .filter((entry) => entry.kind === "organization" && entry.status === "active")
      .filter((entry) => {
        const orgProfile = project.worldProfiles.find(
          (profileEntry) => profileEntry.entityId === entry.id && !profileEntry.archivedAt,
        );
        return orgProfile?.seatEntityId === location.id;
      })
      .sort((left, right) => left.name.localeCompare(right.name) || left.id.localeCompare(right.id))
      .map(entityReference);
    const scenes: LocationMapSceneReference[] = activeScenes
      .filter((scene) => scene.locationEntityId === location.id)
      .map((scene) => ({ id: scene.id, title: scene.title, documentId: scene.documentId }));
    const events: EventReference[] = activeEvents
      .filter((event) => event.locationEntityId === location.id)
      .map((event) => ({ id: event.id, title: event.title }));
    const transitions = listMockWorldTransitions(project, location.id, null, buildEvidence);
    return {
      entity: entityReference(location),
      profile: profile ? buildProfile(profile) : null,
      parent: parentEntity ? entityReference(parentEntity) : null,
      explicitRegion: placements.get(location.id) ?? null,
      effectiveRegion: region.effective,
      depth: region.depth,
      path: region.path,
      children: children.get(location.id) ?? [],
      organizations,
      scenes,
      events,
      transitions,
    };
  });

  locations.sort((left, right) => {
    const leftRegion = left.effectiveRegion?.toLocaleLowerCase() ?? "";
    const rightRegion = right.effectiveRegion?.toLocaleLowerCase() ?? "";
    return (
      Number(left.effectiveRegion === null) - Number(right.effectiveRegion === null) ||
      leftRegion.localeCompare(rightRegion) ||
      left.depth - right.depth ||
      left.entity.name.localeCompare(right.entity.name) ||
      left.entity.id.localeCompare(right.entity.id)
    );
  });
  return { locations };
}

export function saveMockLocationMapPlacement(
  project: LocationMapProject,
  input: SaveLocationMapPlacementInput,
): LocationMapPlacement {
  const label = regionLabel(input.regionLabel);
  const entityId = input.entityId.trim();
  activeLocation(project, entityId);
  project.locationMapPlacements ??= [];
  const timestamp = now();
  const existing = project.locationMapPlacements.find((entry) => entry.entityId === entityId);
  if (existing) {
    existing.regionLabel = label;
    existing.updatedAt = timestamp;
    project.updatedAt = timestamp;
    return { ...existing };
  }
  const placement: MockLocationMapPlacement = {
    entityId,
    regionLabel: label,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  project.locationMapPlacements.push(placement);
  project.updatedAt = timestamp;
  return { ...placement };
}

export function clearMockLocationMapPlacement(project: LocationMapProject, entityId: string): null {
  const targetId = entityId.trim();
  activeLocation(project, targetId);
  const existing = (project.locationMapPlacements ?? []).find(
    (entry) => entry.entityId === targetId,
  );
  if (!existing) {
    throw new IpcError("validation_error", "This location has no saved region to clear.");
  }
  project.locationMapPlacements = (project.locationMapPlacements ?? []).filter(
    (entry) => entry.entityId !== targetId,
  );
  project.updatedAt = now();
  return null;
}

function isDemo(project: LocationMapProject): boolean {
  return (
    project.name === "The Cartographer's Daughter" ||
    Boolean(project.path?.endsWith("The Cartographer's Daughter"))
  );
}

function ensureInlandRoadEntity(project: LocationMapProject): void {
  if (project.entities.some((entry) => entry.id === STORY_GRAPH_IDS.inlandRoad)) return;
  const timestamp = project.createdAt;
  project.entities.push({
    id: STORY_GRAPH_IDS.inlandRoad,
    kind: "location",
    name: "The Inland Road",
    description:
      "The road inland that the survey maps leave off. It curves toward a village that no longer exists.",
    status: "active",
    createdAt: timestamp,
    updatedAt: timestamp,
    archivedAt: null,
    aliases: [
      {
        id: newId(),
        entityId: STORY_GRAPH_IDS.inlandRoad,
        name: "The Inland Road",
        isPrimary: true,
        createdAt: timestamp,
      },
    ],
    facts: [],
  });
}

function ensureProfile(
  project: LocationMapProject,
  entityId: string,
  profile: Omit<
    MockLocationMapProfile,
    "entityId" | "createdAt" | "updatedAt" | "reviewedAt" | "archivedAt" | "reviewNote" | "evidence"
  > & {
    evidence?: MockRecordEvidence[];
  },
): void {
  if (project.worldProfiles.some((entry) => entry.entityId === entityId && !entry.archivedAt)) {
    return;
  }
  const timestamp = project.createdAt;
  project.worldProfiles.push({
    ...profile,
    entityId,
    reviewNote: "",
    createdAt: timestamp,
    updatedAt: timestamp,
    reviewedAt: null,
    archivedAt: null,
    evidence: profile.evidence ?? [],
  });
}

export function seedMockLocationMap(project: LocationMapProject): void {
  project.locationMapPlacements ??= [];
  ensureInlandRoadEntity(project);
  const document = project.documents[0];
  const revision = document ? project.revisions[document.id]?.[0] : undefined;
  const excerpt = "The tide went out at dawn and did not come back.";
  const evidence: MockRecordEvidence[] =
    document && revision
      ? [
          {
            id: LOCATION_MAP_IDS.saltmereEvidence,
            documentId: document.id,
            revisionId: revision.id,
            blockIndex: 0,
            charStart: null,
            charEnd: null,
            excerpt,
            excerptHash: hashContent(excerpt),
            createdAt: project.createdAt,
          },
        ]
      : [];
  ensureProfile(project, STORY_GRAPH_IDS.harbour, {
    id: LOCATION_MAP_IDS.saltmereProfile,
    kind: "location",
    parentEntityId: null,
    seatEntityId: null,
    summary: "The harbour village where every map in the house is wrong in the same place.",
    details: "Tide flats, a narrow harbour, and one road inland that the survey records leave off.",
    foundedLabel: null,
    dissolvedLabel: null,
    reviewStatus: "unreviewed",
    evidence,
  });
  ensureProfile(project, STORY_GRAPH_IDS.office, {
    id: LOCATION_MAP_IDS.officeProfile,
    kind: "organization",
    parentEntityId: null,
    seatEntityId: STORY_GRAPH_IDS.harbour,
    summary: "Keeps the survey records that leave the inland road off the map.",
    details: "A stiff, salt-stained office on the harbour front.",
    foundedLabel: null,
    dissolvedLabel: null,
    reviewStatus: "unreviewed",
  });
  ensureProfile(project, STORY_GRAPH_IDS.inlandRoad, {
    id: LOCATION_MAP_IDS.inlandRoadProfile,
    kind: "location",
    parentEntityId: STORY_GRAPH_IDS.harbour,
    seatEntityId: null,
    summary: "The road inland that the maps leave off.",
    details: "It curves toward a village that no longer exists.",
    foundedLabel: null,
    dissolvedLabel: null,
    reviewStatus: "unreviewed",
  });
}

export function migrateMockLocationMap(project: LocationMapProject): void {
  project.locationMapPlacements ??= [];
  const previous = project.databaseSchemaVersion;
  if (previous === undefined || previous < 21) {
    if (isDemo(project)) seedMockLocationMap(project);
    project.databaseSchemaVersion = 21;
  }
}
