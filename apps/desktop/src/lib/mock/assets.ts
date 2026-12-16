import type {
  EntityKind,
  ImportVisualAssetInput,
  ReviewVisualAssetPublicationInput,
  SetVisualAssetLifecycleInput,
  UpdateVisualAssetInput,
  VisualAsset,
  VisualAssetContent,
  VisualAssetEntityLink,
  VisualAssetLifecycleStatus,
  VisualAssetOrigin,
  VisualAssetPublicationStatus,
  VisualAssetType,
} from "@writer-copilot/contracts";
import { IpcError } from "@/lib/errors";
import { newId, now } from "@/lib/mock/records";
import { VISUAL_SAMPLE_IMAGES } from "@/lib/visual-sample-images";

export interface MockVisualAsset {
  id: string;
  title: string;
  assetType: VisualAssetType;
  origin: VisualAssetOrigin;
  lifecycleStatus: VisualAssetLifecycleStatus;
  publicationStatus: VisualAssetPublicationStatus;
  publicationNote: string;
  publicationReviewedAt: string | null;
  description: string;
  altText: string | null;
  filePath: string;
  originalFileName: string;
  contentHash: string;
  mimeType: string;
  byteSize: number;
  sourceUrl: string | null;
  creator: string | null;
  attribution: string | null;
  license: string | null;
  restrictions: string | null;
  provider: string | null;
  model: string | null;
  prompt: string | null;
  generationSettings: string | null;
  createdAt: string;
  updatedAt: string;
  linkedEntityIds: string[];
}

export interface MockVisualAssetContent {
  mimeType: string;
  dataBase64: string;
}

export interface MockVisualAssetEntity {
  id: string;
  name: string;
  kind: EntityKind;
  status: "active" | "archived";
}

export interface VisualAssetProject {
  createdAt: string;
  updatedAt: string;
  entities: MockVisualAssetEntity[];
  databaseSchemaVersion?: number;
  visualAssets?: MockVisualAsset[];
  visualAssetContents?: Record<string, MockVisualAssetContent>;
}

export const MAX_VISUAL_BYTES = 12 * 1024 * 1024;

const ASSET_TYPES: VisualAssetType[] = [
  "character",
  "location",
  "environment",
  "scene",
  "event",
  "object",
  "map",
  "diagram",
  "moodBoard",
  "storyboard",
  "cover",
  "interiorIllustration",
  "promotional",
  "other",
];
const LIFECYCLE_STATUSES: VisualAssetLifecycleStatus[] = [
  "reference",
  "exploratory",
  "candidate",
  "approved",
  "productionReady",
  "published",
  "superseded",
];
const PUBLICATION_STATUSES: VisualAssetPublicationStatus[] = [
  "unreviewed",
  "approved",
  "notApproved",
];

const SAMPLE_IDS = {
  map: "10000000-0000-7000-8000-000000000101",
  character: "10000000-0000-7000-8000-000000000102",
  environment: "10000000-0000-7000-8000-000000000103",
} as const;

function hasDisallowedControl(text: string): boolean {
  return [...text].some(
    (character) =>
      /\p{Cc}/u.test(character) && character !== "\n" && character !== "\r" && character !== "\t",
  );
}

function boundedText(text: string, label: string, max: number): string {
  if ([...text].length > max) {
    throw new IpcError("validation_error", `${label} must be ${max} characters or fewer.`);
  }
  if (hasDisallowedControl(text)) {
    throw new IpcError("validation_error", `${label} must not contain control characters.`);
  }
  return text;
}

function requiredText(value: string, label: string, max: number): string {
  const text = value.trim();
  if (!text) {
    throw new IpcError("validation_error", `Enter a ${label} before saving.`);
  }
  return boundedText(text, label, max);
}

function optionalText(value: string | null | undefined, label: string, max: number): string | null {
  const text = value?.trim() ?? "";
  if (!text) return null;
  return boundedText(text, label, max);
}

function sourceUrl(value: string | null | undefined): string | null {
  const url = optionalText(value, "source URL", 2_000);
  if (!url) return null;
  const lower = url.toLowerCase();
  const remainder = lower.startsWith("https://")
    ? url.slice(8)
    : lower.startsWith("http://")
      ? url.slice(7)
      : "";
  if (
    (!lower.startsWith("http://") && !lower.startsWith("https://")) ||
    !remainder.trim() ||
    /\s/.test(url)
  ) {
    throw new IpcError("validation_error", "Source URL must start with http:// or https://.");
  }
  return url;
}

function assertAssetType(value: string): asserts value is VisualAssetType {
  if (!ASSET_TYPES.includes(value as VisualAssetType)) {
    throw new IpcError("validation_error", "Choose a valid visual asset type.");
  }
}

function assertLifecycleStatus(value: string): asserts value is VisualAssetLifecycleStatus {
  if (!LIFECYCLE_STATUSES.includes(value as VisualAssetLifecycleStatus)) {
    throw new IpcError("validation_error", "Choose a valid visual asset lifecycle status.");
  }
}

function assertPublicationStatus(value: string): asserts value is VisualAssetPublicationStatus {
  if (!PUBLICATION_STATUSES.includes(value as VisualAssetPublicationStatus)) {
    throw new IpcError("validation_error", "Choose a valid publication rights status.");
  }
}

interface VisualFields {
  title: string;
  assetType: VisualAssetType;
  description: string;
  altText: string | null;
  sourceUrl: string | null;
  creator: string | null;
  attribution: string | null;
  license: string | null;
  restrictions: string | null;
}

function validateFields(input: {
  title: string;
  assetType: VisualAssetType;
  description: string;
  altText: string | null;
  sourceUrl: string | null;
  creator: string | null;
  attribution: string | null;
  license: string | null;
  restrictions: string | null;
}): VisualFields {
  assertAssetType(input.assetType);
  return {
    title: requiredText(input.title, "visual title", 200),
    assetType: input.assetType,
    description: boundedText(input.description.trim(), "description", 4_000),
    altText: optionalText(input.altText, "alt text", 500),
    sourceUrl: sourceUrl(input.sourceUrl),
    creator: optionalText(input.creator, "creator", 200),
    attribution: optionalText(input.attribution, "attribution", 1_000),
    license: optionalText(input.license, "license", 500),
    restrictions: optionalText(input.restrictions, "restrictions", 2_000),
  };
}

function validateEntityIds(raw: string[]): string[] {
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const value of raw) {
    const id = value.trim();
    if (!id) throw new IpcError("validation_error", "Choose an entity before linking it.");
    if (seen.has(id)) {
      throw new IpcError("validation_error", "Each entity can be linked only once.");
    }
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

function requireActiveEntities(project: VisualAssetProject, entityIds: string[]): void {
  for (const entityId of entityIds) {
    if (!project.entities.some((entity) => entity.id === entityId && entity.status === "active")) {
      throw new IpcError("validation_error", "Choose an active story entity.");
    }
  }
}

function base64ByteLength(value: string): number {
  const clean = value.replace(/\s/g, "");
  const padding = clean.endsWith("==") ? 2 : clean.endsWith("=") ? 1 : 0;
  return Math.floor((clean.length * 3) / 4) - padding;
}

function decodeBase64(value: string): number[] {
  let binary: string;
  try {
    binary = atob(value.replace(/\s/g, ""));
  } catch {
    throw new IpcError("validation_error", "Choose a PNG, JPEG, or WebP image.");
  }
  const bytes = new Array<number>(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

interface ImageFormat {
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  extension: "png" | "jpg" | "webp";
}

function validateImageBytes(bytes: number[]): ImageFormat {
  if (bytes.length === 0) {
    throw new IpcError("validation_error", "The chosen image file is empty.");
  }
  if (bytes.length > MAX_VISUAL_BYTES) {
    throw new IpcError("validation_error", "Choose an image file of 12 MiB or less.");
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mimeType: "image/png", extension: "png" };
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mimeType: "image/jpeg", extension: "jpg" };
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { mimeType: "image/webp", extension: "webp" };
  }
  throw new IpcError("validation_error", "Choose a PNG, JPEG, or WebP image.");
}

function bytesToBase64(bytes: number[]): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function bytesForFormat(
  format: ImageFormat,
  fallbackDataUrl: string,
): { bytes: number[]; dataBase64: string } {
  if (format.mimeType === "image/png") {
    const comma = fallbackDataUrl.indexOf(",");
    const base64 = fallbackDataUrl.slice(comma + 1);
    return { bytes: decodeBase64(base64), dataBase64: base64 };
  }
  if (format.mimeType === "image/jpeg") {
    // Minimal JPEG signature plus a short deterministic body for mock local paths.
    const bytes = [
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9,
    ];
    return { bytes, dataBase64: bytesToBase64(bytes) };
  }
  // Minimal RIFF/WEBP container for mock local paths.
  const bytes = [
    0x52, 0x49, 0x46, 0x46, 0x1a, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
    0x0e, 0x00, 0x00, 0x00, 0x30, 0x01, 0x00, 0x9d, 0x01, 0x2a, 0x01, 0x00, 0x01, 0x00, 0x01, 0x00,
  ];
  return { bytes, dataBase64: bytesToBase64(bytes) };
}

function mockHash(value: string): string {
  let output = "";
  for (let round = 0; round < 8; round += 1) {
    let hash = (0x811c9dc5 ^ Math.imul(round + 1, 0x9e3779b1)) >>> 0;
    for (let index = 0; index < value.length; index += 1) {
      hash ^= value.charCodeAt(index);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    output += hash.toString(16).padStart(8, "0");
  }
  return output;
}

interface ImportedSource {
  format: ImageFormat;
  originalFileName: string;
  dataBase64: string;
  byteSize: number;
  contentHash: string;
}

function decodeImportSource(path: string): ImportedSource {
  const source = path.trim();
  if (!source) {
    throw new IpcError("validation_error", "Choose an image file before importing.");
  }
  const fallback = VISUAL_SAMPLE_IMAGES[0]!.dataUrl;
  if (source.toLowerCase().startsWith("data:")) {
    const match = /^data:[^;,]+;base64,([\s\S]*)$/i.exec(source);
    if (!match) {
      throw new IpcError("validation_error", "Choose a PNG, JPEG, or WebP image.");
    }
    const raw = match[1]!.replace(/\s/g, "");
    if (base64ByteLength(raw) > MAX_VISUAL_BYTES) {
      throw new IpcError("validation_error", "Choose an image file of 12 MiB or less.");
    }
    const bytes = decodeBase64(raw);
    const format = validateImageBytes(bytes);
    const dataBase64 = bytesToBase64(bytes);
    return {
      format,
      originalFileName: `image.${format.extension}`,
      dataBase64,
      byteSize: bytes.length,
      contentHash: mockHash(`${format.mimeType}:${dataBase64}`),
    };
  }
  const fileName = source.split(/[\\/]/).pop()?.trim() ?? "";
  const extension = /\.(png|jpe?g|webp)$/i.exec(fileName)?.[1]?.toLowerCase();
  if (!fileName || !extension) {
    throw new IpcError("validation_error", "Choose a PNG, JPEG, or WebP image.");
  }
  if ([...fileName].length > 500) {
    throw new IpcError("validation_error", "The image file name must be 500 characters or fewer.");
  }
  if (hasDisallowedControl(fileName)) {
    throw new IpcError("validation_error", "The image file name is not valid.");
  }
  const format: ImageFormat =
    extension === "png"
      ? { mimeType: "image/png", extension: "png" }
      : extension === "webp"
        ? { mimeType: "image/webp", extension: "webp" }
        : { mimeType: "image/jpeg", extension: "jpg" };
  const { bytes, dataBase64 } = bytesForFormat(format, fallback);
  return {
    format,
    originalFileName: fileName,
    dataBase64,
    byteSize: bytes.length,
    contentHash: mockHash(`${format.mimeType}:${fileName}:${dataBase64}`),
  };
}

function compareText(left: string, right: string): number {
  const normalizedLeft = left.toLocaleLowerCase();
  const normalizedRight = right.toLocaleLowerCase();
  if (normalizedLeft < normalizedRight) return -1;
  if (normalizedLeft > normalizedRight) return 1;
  return 0;
}

function linkedEntities(
  project: VisualAssetProject,
  asset: MockVisualAsset,
): VisualAssetEntityLink[] {
  return asset.linkedEntityIds
    .map((entityId) => project.entities.find((entity) => entity.id === entityId))
    .filter((entity): entity is MockVisualAssetEntity => Boolean(entity))
    .map((entity) => ({
      entityId: entity.id,
      name: entity.name,
      kind: entity.kind,
      archived: entity.status !== "active",
    }))
    .sort(
      (left, right) =>
        compareText(left.name, right.name) || left.entityId.localeCompare(right.entityId),
    );
}

function mockVisualAsset(project: VisualAssetProject, asset: MockVisualAsset): VisualAsset {
  return {
    id: asset.id,
    title: asset.title,
    assetType: asset.assetType,
    origin: asset.origin,
    lifecycleStatus: asset.lifecycleStatus,
    publicationStatus: asset.publicationStatus,
    publicationNote: asset.publicationNote,
    publicationReviewedAt: asset.publicationReviewedAt,
    description: asset.description,
    altText: asset.altText,
    filePath: asset.filePath,
    originalFileName: asset.originalFileName,
    contentHash: asset.contentHash,
    mimeType: asset.mimeType,
    byteSize: asset.byteSize,
    fileAvailable: Boolean(project.visualAssetContents?.[asset.id]),
    sourceUrl: asset.sourceUrl,
    creator: asset.creator,
    attribution: asset.attribution,
    license: asset.license,
    restrictions: asset.restrictions,
    provider: asset.provider,
    model: asset.model,
    prompt: asset.prompt,
    generationSettings: asset.generationSettings,
    createdAt: asset.createdAt,
    updatedAt: asset.updatedAt,
    linkedEntities: linkedEntities(project, asset),
  };
}

function findAsset(project: VisualAssetProject, assetId: string): MockVisualAsset {
  const asset = project.visualAssets?.find((entry) => entry.id === assetId);
  if (!asset) {
    throw new IpcError("validation_error", "That visual asset no longer exists in this project.");
  }
  return asset;
}

function requireMutableAsset(asset: MockVisualAsset): void {
  if (asset.lifecycleStatus === "superseded") {
    throw new IpcError("validation_error", "A superseded visual asset cannot be changed.");
  }
}

function isApprovedLifecycle(status: VisualAssetLifecycleStatus): boolean {
  return status === "approved" || status === "productionReady" || status === "published";
}

function sampleContent(sampleId: "character" | "environment" | "map"): {
  dataUrl: string;
  name: string;
} {
  const sample = VISUAL_SAMPLE_IMAGES.find((entry) => entry.id === sampleId)!;
  return { dataUrl: sample.dataUrl, name: sample.name };
}

function seededAsset(
  project: VisualAssetProject,
  input: {
    id: string;
    title: string;
    assetType: VisualAssetType;
    lifecycleStatus: VisualAssetLifecycleStatus;
    publicationStatus: VisualAssetPublicationStatus;
    publicationNote: string;
    publicationReviewedAt: string | null;
    description: string;
    altText: string;
    sourceUrl: string | null;
    creator: string | null;
    attribution: string | null;
    license: string | null;
    restrictions: string | null;
    sampleId: "character" | "environment" | "map";
    offsetMs: number;
  },
): void {
  const sample = sampleContent(input.sampleId);
  const baseMilliseconds = Date.parse(project.createdAt);
  const timestamp = new Date(
    (Number.isFinite(baseMilliseconds) ? baseMilliseconds : Date.now()) + input.offsetMs,
  ).toISOString();
  const base64 = sample.dataUrl.slice(sample.dataUrl.indexOf(",") + 1);
  const byteSize = base64ByteLength(base64);
  const asset: MockVisualAsset = {
    id: input.id,
    title: input.title,
    assetType: input.assetType,
    origin: "imported",
    lifecycleStatus: input.lifecycleStatus,
    publicationStatus: input.publicationStatus,
    publicationNote: input.publicationNote,
    publicationReviewedAt: input.publicationReviewedAt,
    description: input.description,
    altText: input.altText,
    filePath: `assets/images/${input.id}/${input.id}.png`,
    originalFileName: sample.name,
    contentHash: mockHash(`image/png:${base64}`),
    mimeType: "image/png",
    byteSize,
    sourceUrl: input.sourceUrl,
    creator: input.creator,
    attribution: input.attribution,
    license: input.license,
    restrictions: input.restrictions,
    provider: null,
    model: null,
    prompt: null,
    generationSettings: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    linkedEntityIds: [],
  };
  project.visualAssets ??= [];
  project.visualAssetContents ??= {};
  project.visualAssets.push(asset);
  project.visualAssetContents[asset.id] = { mimeType: "image/png", dataBase64: base64 };
}

export function seedMockVisualAssets(project: VisualAssetProject): void {
  project.visualAssets ??= [];
  project.visualAssetContents ??= {};
  if (project.visualAssets.length > 0) return;
  const baseMilliseconds = Date.parse(project.createdAt);
  const base = Number.isFinite(baseMilliseconds) ? baseMilliseconds : Date.now();
  seededAsset(project, {
    id: SAMPLE_IDS.map,
    title: "Chart of the missing road",
    assetType: "map",
    lifecycleStatus: "reference",
    publicationStatus: "unreviewed",
    publicationNote: "",
    publicationReviewedAt: null,
    description: "An early chart tracing the road inland that no longer appears on survey maps.",
    altText: "Parchment coastline map with a dashed vermilion road and an ink compass mark.",
    sourceUrl: "https://studio.example/archive/chart-of-the-missing-road",
    creator: "Ink & Salt Studio",
    attribution: "Studio sketchbook, first pass",
    license: "All rights reserved",
    restrictions: "Internal reference only.",
    sampleId: "map",
    offsetMs: 1_000,
  });
  seededAsset(project, {
    id: SAMPLE_IDS.character,
    title: "Mara at the tideline",
    assetType: "character",
    lifecycleStatus: "approved",
    publicationStatus: "approved",
    publicationNote: "Commissioned artwork; publication cleared for print and ebook.",
    publicationReviewedAt: new Date(base + 3_000).toISOString(),
    description: "Character study of Mara standing at the waterline beside her father's boat.",
    altText: "Ink silhouette of a woman standing at a vermilion horizon beside a boat.",
    sourceUrl: "https://studio.example/portfolio/mara-at-the-tideline",
    creator: "Ink & Salt Studio",
    attribution: "Commissioned for The Cartographer's Daughter",
    license: "Exclusive project license",
    restrictions: "No standalone resale.",
    sampleId: "character",
    offsetMs: 2_000,
  });
  seededAsset(project, {
    id: SAMPLE_IDS.environment,
    title: "The house that moved",
    assetType: "environment",
    lifecycleStatus: "candidate",
    publicationStatus: "notApproved",
    publicationNote: "Reference photo rights still need a license check.",
    publicationReviewedAt: new Date(base + 4_000).toISOString(),
    description:
      "Environment study of the house above the channel, with tide line and lit windows.",
    altText: "Dark house silhouetted on a sea hill with two paper-lit windows and a red roof.",
    sourceUrl: null,
    creator: null,
    attribution: "Internal environment study",
    license: "Pending review",
    restrictions: "Do not publish until reference photo rights are cleared.",
    sampleId: "environment",
    offsetMs: 3_000,
  });
}

export function migrateMockVisualAssets(project: VisualAssetProject): void {
  const previous = project.databaseSchemaVersion;
  const hadAssetsArray = Array.isArray(project.visualAssets);
  project.visualAssets ??= [];
  project.visualAssetContents ??= {};
  if (previous === undefined || previous < 19) {
    if (!hadAssetsArray || project.visualAssets.length === 0) {
      seedMockVisualAssets(project);
    }
    project.databaseSchemaVersion = 19;
  }
}

export function listMockVisualAssets(project: VisualAssetProject): VisualAsset[] {
  return [...(project.visualAssets ?? [])]
    .sort(
      (left, right) =>
        compareText(left.title, right.title) ||
        left.createdAt.localeCompare(right.createdAt) ||
        left.id.localeCompare(right.id),
    )
    .map((asset) => mockVisualAsset(project, asset));
}

export function importMockVisualAsset(
  project: VisualAssetProject,
  input: ImportVisualAssetInput,
): VisualAsset {
  const fields = validateFields(input);
  const entityIds = validateEntityIds(input.entityIds);
  requireActiveEntities(project, entityIds);
  const source = decodeImportSource(input.path);
  const assetId = newId();
  const timestamp = now();
  const asset: MockVisualAsset = {
    id: assetId,
    title: fields.title,
    assetType: fields.assetType,
    origin: "imported",
    lifecycleStatus: "reference",
    publicationStatus: "unreviewed",
    publicationNote: "",
    publicationReviewedAt: null,
    description: fields.description,
    altText: fields.altText,
    filePath: `assets/images/${assetId}/${assetId}.${source.format.extension}`,
    originalFileName: source.originalFileName,
    contentHash: source.contentHash,
    mimeType: source.format.mimeType,
    byteSize: source.byteSize,
    sourceUrl: fields.sourceUrl,
    creator: fields.creator,
    attribution: fields.attribution,
    license: fields.license,
    restrictions: fields.restrictions,
    provider: null,
    model: null,
    prompt: null,
    generationSettings: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    linkedEntityIds: entityIds,
  };
  project.visualAssets ??= [];
  project.visualAssetContents ??= {};
  project.visualAssets.push(asset);
  project.visualAssetContents[assetId] = {
    mimeType: source.format.mimeType,
    dataBase64: source.dataBase64,
  };
  project.updatedAt = timestamp;
  return mockVisualAsset(project, asset);
}

export function updateMockVisualAsset(
  project: VisualAssetProject,
  input: UpdateVisualAssetInput,
): VisualAsset {
  const fields = validateFields(input);
  const entityIds = validateEntityIds(input.entityIds);
  const asset = findAsset(project, input.assetId);
  requireMutableAsset(asset);
  requireActiveEntities(project, entityIds);
  const provenanceChanged =
    asset.sourceUrl !== fields.sourceUrl ||
    asset.creator !== fields.creator ||
    asset.attribution !== fields.attribution ||
    asset.license !== fields.license ||
    asset.restrictions !== fields.restrictions;
  if (provenanceChanged && asset.lifecycleStatus === "published") {
    throw new IpcError(
      "validation_error",
      "Change the lifecycle status before editing provenance on a published visual asset.",
    );
  }
  const timestamp = now();
  asset.title = fields.title;
  asset.assetType = fields.assetType;
  asset.description = fields.description;
  asset.altText = fields.altText;
  asset.sourceUrl = fields.sourceUrl;
  asset.creator = fields.creator;
  asset.attribution = fields.attribution;
  asset.license = fields.license;
  asset.restrictions = fields.restrictions;
  asset.linkedEntityIds = entityIds;
  asset.updatedAt = timestamp;
  if (provenanceChanged) {
    asset.publicationStatus = "unreviewed";
    asset.publicationNote = "";
    asset.publicationReviewedAt = null;
  }
  project.updatedAt = timestamp;
  return mockVisualAsset(project, asset);
}

export function setMockVisualAssetLifecycle(
  project: VisualAssetProject,
  input: SetVisualAssetLifecycleInput,
): VisualAsset {
  assertLifecycleStatus(input.status);
  const asset = findAsset(project, input.assetId);
  requireMutableAsset(asset);
  const current = asset.lifecycleStatus;
  if (current === input.status) {
    throw new IpcError("validation_error", "That visual asset already has this status.");
  }
  if (input.status === "superseded" && !isApprovedLifecycle(current)) {
    throw new IpcError("validation_error", "Only an approved visual asset can be superseded.");
  }
  if (
    input.status === "productionReady" &&
    !(current === "approved" || current === "productionReady" || current === "published")
  ) {
    throw new IpcError(
      "validation_error",
      "Approve the visual asset before marking it production ready.",
    );
  }
  if (input.status === "published") {
    if (current !== "approved" && current !== "productionReady") {
      throw new IpcError("validation_error", "Approve the visual asset before publishing it.");
    }
    if (asset.publicationStatus !== "approved") {
      throw new IpcError(
        "validation_error",
        "Approve publication rights before marking this visual asset published.",
      );
    }
  }
  const timestamp = now();
  asset.lifecycleStatus = input.status;
  asset.updatedAt = timestamp;
  project.updatedAt = timestamp;
  return mockVisualAsset(project, asset);
}

export function reviewMockVisualAssetPublication(
  project: VisualAssetProject,
  input: ReviewVisualAssetPublicationInput,
): VisualAsset {
  assertPublicationStatus(input.status);
  const note = optionalText(input.note, "publication note", 1_000) ?? "";
  const asset = findAsset(project, input.assetId);
  requireMutableAsset(asset);
  if (asset.lifecycleStatus === "published" && input.status !== "approved") {
    throw new IpcError(
      "validation_error",
      "Change the lifecycle status before removing publication clearance from a published asset.",
    );
  }
  const timestamp = now();
  asset.publicationStatus = input.status;
  asset.publicationNote = note;
  asset.publicationReviewedAt = input.status === "unreviewed" ? null : timestamp;
  asset.updatedAt = timestamp;
  project.updatedAt = timestamp;
  return mockVisualAsset(project, asset);
}

export function getMockVisualAssetContent(
  project: VisualAssetProject,
  assetId: string,
): VisualAssetContent {
  const asset = findAsset(project, assetId);
  const content = project.visualAssetContents?.[asset.id];
  if (!content) {
    throw new IpcError(
      "validation_error",
      "The image file for this visual asset is missing from the project.",
    );
  }
  return { mimeType: content.mimeType, dataBase64: content.dataBase64 };
}

export { SAMPLE_IDS };
