import type {
  AddEntityAliasInput,
  AddVisualBoardItemInput,
  AdvisoryNote,
  AdvisoryNoteList,
  AdvisoryNoteStatus,
  AppInfo,
  ArchivedDocumentSummary,
  BatchResolveContinuityFindingsInput,
  BatchResolveReviewItemsInput,
  BatchReviewOutcome,
  BatchReviewOutcomeStatus,
  BatchReviewResult,
  BookSummary,
  DuplicateProjectInput,
  RecordSearchKind,
  RecordSearchResult,
  RelocateProjectInput,
  RenameProjectInput,
  SearchRecordsInput,
  SearchRecordsResult,
  SplitChapterInput,
  SplitChapterResult,
  CommitRevisionInput,
  CommittedBlocks,
  ContextPackage,
  ContextPackageInput,
  LocalAssistantSettings,
  StartLocalAssistantRunInput,
  ContinuityFinding,
  ContinuityFindingList,
  CreateBookInput,
  CreateDocumentInput,
  CreateEntityInput,
  CreateEventInput,
  CreateFactInput,
  CreateNarrativeFrameInput,
  CreateNarrativeTimelineInput,
  CreateProjectInput,
  CreateRelationshipInput,
  CreateSceneInput,
  CreateVisualBoardInput,
  CreateSnapshotInput,
  CreateWorldProfileInput,
  DialogueAttribution,
  DialogueAttributionList,
  DocumentContent,
  EditorialBrief,
  EditorialSignal,
  EditorialSignalList,
  EditorialSignalRule,
  EditorialSignalStatus,
  ListEditorialSignalsInput,
  ResolveEditorialSignalInput,
  ScanEditorialSignalsResult,
  DocumentSummary,
  EntityAlias,
  EntityDetail,
  EntityEvidence,
  EntityFact,
  EntityFilter,
  EntityKind,
  EntityMention,
  EntityMentionList,
  EntityReference,
  EntityRelationship,
  EntityRelationships,
  EntitySummary,
  ExportResult,
  ImportPreview,
  ImportProjectArchiveInput,
  ImportResult,
  ProjectArchiveExportResult,
  ProjectArchiveImportResult,
  ProjectArchivePreview,
  ImportVisualAssetInput,
  LinkCharacterKnowledgeEvidenceInput,
  LinkMeaningRecordEvidenceInput,
  LinkSocialResponseEvidenceInput,
  LinkWorldRuleEvidenceInput,
  LinkWorldTransitionEvidenceInput,
  ListCanonReviewItemsInput,
  ReviewMeaningRecordInput,
  ReviewSocialResponseInput,
  ReviewWorldRuleInput,
  ReviewWorldTransitionInput,
  SaveLocationMapPlacementInput,
  SaveMeaningRecordInput,
  SaveResearchNoteInput,
  SavePublicationSettingsInput,
  SaveResearchSourceInput,
  SaveSocialResponseInput,
  SaveWorldRuleExceptionInput,
  SaveWorldRuleInput,
  SaveWorldRuleInterpretationInput,
  SaveWorldTransitionInput,
  LinkCharacterProfileEvidenceInput,
  LinkCharacterStateEvidenceInput,
  LinkEventEvidenceInput,
  LinkEventParticipantInput,
  LinkEventSceneInput,
  LinkEvidenceInput,
  LinkRelationshipEvidenceInput,
  LinkSceneParticipantInput,
  MoveVisualBoardItemInput,
  LinkWorldProfileEvidenceInput,
  ListContinuityFindingsInput,
  ListDialogueAttributionsInput,
  ListEntityMentionsInput,
  ListSceneEventProposalsInput,
  NarrativeDistance,
  NarrativeEvent,
  NarrativeFrame,
  NarrativeStructure,
  StoryMap,
  NarrativeTense,
  NarrativeTimeline,
  PointOfView,
  ProjectHealth,
  ProjectStyleProfile,
  ProjectSummary,
  PublicationSettings,
  RecentProject,
  RenameDocumentInput,
  ReviewCharacterKnowledgeInput,
  ReviewEventInput,
  ReviewFactInput,
  ReviewQueueInput,
  ReviewQueueResponse,
  ReviewRelationshipInput,
  ReviewSceneInput,
  ResolveContinuityFindingInput,
  ResolveDialogueAttributionInput,
  ResolveEntityMentionInput,
  ResolveEventProposalInput,
  ResolveSceneProposalInput,
  ReviewVisualAssetPublicationInput,
  ReviewWorldProfileInput,
  ReorderDocumentInput,
  RevisionContent,
  RevisionSummary,
  SaveCharacterKnowledgeInput,
  SaveCharacterProfileInput,
  SaveCharacterStateInput,
  SaveDraftInput,
  SaveDraftResult,
  SaveReaderRevealInput,
  ScanContinuityResult,
  SetVisualAssetLifecycleInput,
  ScanDialogueAttributionsResult,
  ScanEntityMentionsResult,
  Scene,
  SceneEventProposal,
  SearchInput,
  SnapshotSummary,
  UpdateEntityInput,
  UpdateEventInput,
  UpdateFactInput,
  UpdateNarrativeFrameInput,
  UpdateNarrativeTimelineInput,
  UpdateProjectStyleProfileInput,
  UpdateRelationshipInput,
  UpdateSceneInput,
  UpdateVisualAssetInput,
  UpdateVisualBoardInput,
  UpdateVisualBoardItemInput,
  UpdateWorldProfileInput,
  WorkspaceSnapshot,
  WorldProfile,
  WorldProfileKind,
} from "@coauthor/contracts";
import { rebuildMockSearchIndex, searchMockProject } from "@/lib/mock/search";
import { listMockReviewQueue } from "@/lib/mock/review-queue";
import {
  listMockContinuity,
  resolveMockContinuity,
  scanMockContinuity,
  type MockContinuityFinding,
} from "@/lib/mock/continuity";
import {
  listMockDialogue,
  resolveMockDialogueAttribution,
  scanMockDialogue,
} from "@/lib/mock/dialogue-attribution";
import {
  listMockProposals,
  resolveMockProposal,
  scanMockProposals,
} from "@/lib/mock/scene-extraction";
import {
  archiveMockCharacterState,
  getMockCharacterProfile,
  linkMockCharacterProfileEvidence,
  linkMockCharacterStateEvidence,
  listMockCharacterStates,
  saveMockCharacterProfile,
  saveMockCharacterState,
  unlinkMockCharacterProfileEvidence,
  unlinkMockCharacterStateEvidence,
  type MockCharacterProfile,
  type MockCharacterState,
} from "@/lib/mock/characters";
import {
  archiveMockCharacterKnowledge,
  archiveMockReaderReveal,
  linkMockCharacterKnowledgeEvidence,
  listMockCharacterKnowledge,
  listMockReaderReveals,
  reviewMockCharacterKnowledge,
  saveMockCharacterKnowledge,
  saveMockReaderReveal,
  unlinkMockCharacterKnowledgeEvidence,
  type MockCharacterKnowledge,
  type MockReaderReveal,
} from "@/lib/mock/knowledge";
import {
  archiveMockWorldTransition,
  linkMockWorldTransitionEvidence,
  listMockWorldTransitions,
  reviewMockWorldTransition,
  saveMockWorldTransition,
  unlinkMockWorldTransitionEvidence,
  type MockWorldTransition,
} from "@/lib/mock/world-transitions";
import {
  archiveMockSocialResponse,
  linkMockSocialResponseEvidence,
  listMockSocialResponses,
  reviewMockSocialResponse,
  saveMockSocialResponse,
  type MockSocialResponse,
  unlinkMockSocialResponseEvidence,
} from "@/lib/mock/social-responses";
import {
  archiveMockMeaningRecord,
  linkMockMeaningRecordEvidence,
  listMockMeaningRecords,
  reviewMockMeaningRecord,
  saveMockMeaningRecord,
  type MockMeaningRecord,
  unlinkMockMeaningRecordEvidence,
} from "@/lib/mock/meaning";
import {
  archiveMockResearchNote,
  archiveMockResearchSource,
  listMockResearchNotes,
  listMockResearchSources,
  migrateMockResearch,
  saveMockResearchNote,
  saveMockResearchSource,
  seedMockResearch,
  type MockResearchNote,
  type MockResearchSource,
} from "@/lib/mock/research";
import {
  defaultMockPublicationSettings,
  migrateMockPublication,
  mockPublicationPreflight,
  publicationWarningsForProject,
  saveMockPublicationSettings,
} from "@/lib/mock/publication";
import { getMockCanonReviewSummary, listMockCanonReviewItems } from "@/lib/mock/canon";
import { buildMockEditorialBrief } from "@/lib/mock/editorial-brief";
import { buildMockContextPackage } from "@/lib/mock/context-package";
import {
  MockLocalAssistant,
  defaultLocalAssistantSettings,
  migrateMockLocalAssistant,
  type MockIntelligenceRun,
  type MockIntelligenceSuggestion,
} from "@/lib/mock/local-assistant";
import {
  listMockAdvisoryNotes,
  setMockAdvisoryNoteStatus,
  type MockAdvisoryFreshness,
} from "@/lib/mock/advisory-notes";
import {
  getMockVisualAssetContent,
  importMockVisualAsset,
  listMockVisualAssets,
  migrateMockVisualAssets,
  reviewMockVisualAssetPublication,
  seedMockVisualAssets,
  setMockVisualAssetLifecycle,
  updateMockVisualAsset,
  type MockVisualAsset,
  type MockVisualAssetContent,
} from "@/lib/mock/assets";
import {
  addMockVisualBoardItem,
  createMockVisualBoard,
  deleteMockVisualBoard,
  listMockVisualBoards,
  migrateMockVisualBoards,
  moveMockVisualBoardItem,
  removeMockVisualBoardItem,
  seedMockVisualBoards,
  updateMockVisualBoard,
  updateMockVisualBoardItem,
  type MockVisualBoard,
} from "@/lib/mock/boards";
import {
  archiveMockWorldRule,
  archiveMockWorldRuleException,
  archiveMockWorldRuleInterpretation,
  linkMockWorldRuleEvidence,
  listMockWorldRuleSuggestions,
  listMockWorldRules,
  reviewMockWorldRule,
  saveMockWorldRule,
  saveMockWorldRuleException,
  saveMockWorldRuleInterpretation,
  type MockWorldRule,
  unlinkMockWorldRuleEvidence,
} from "@/lib/mock/world-rules";
import {
  EMPTY_DOCUMENT_JSON,
  countWordsInDocument,
  nodeText,
  parseEditorDocument,
} from "@/lib/editor-content";
import { IpcError } from "@/lib/errors";
import { migrateLegacyStorage } from "@/lib/storage-migration";
import { STORY_GRAPH_IDS } from "@/lib/mock/story-graph";
import {
  clearMockLocationMapPlacement,
  getMockLocationMap,
  migrateMockLocationMap,
  saveMockLocationMapPlacement,
  seedMockLocationMap,
  type MockLocationMapPlacement,
} from "@/lib/mock/location-map";

const STORAGE_KEY = "coauthor.mock.v1";
const DEFAULT_PARENT = "~/Documents/Coauthor";

interface MockDraft {
  contentJson: string;
  baseRevisionId: string | null;
  savedAt: string;
}

interface MockEntityAlias {
  id: string;
  entityId: string;
  name: string;
  isPrimary: boolean;
  createdAt: string;
}

interface MockFactEvidence {
  id: string;
  documentId: string;
  revisionId: string;
  blockIndex: number;
  charStart: number | null;
  charEnd: number | null;
  excerpt: string;
  excerptHash: string;
  createdAt: string;
}

interface MockFact {
  id: string;
  subjectEntityId: string;
  predicate: string;
  objectEntityId: string | null;
  objectValue: string | null;
  valueType: EntityFact["valueType"];
  frame: EntityFact["frame"];
  timeline: string | null;
  validFrom: string | null;
  validTo: string | null;
  temporalNote: string | null;
  origin: EntityFact["origin"];
  reviewStatus: EntityFact["reviewStatus"];
  reviewNote: string;
  confidence: number | null;
  createdAt: string;
  updatedAt: string;
  reviewedAt: string | null;
  evidence: MockFactEvidence[];
}

interface MockEntity {
  id: string;
  kind: EntitySummary["kind"];
  name: string;
  description: string;
  status: "active" | "archived";
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
  aliases: MockEntityAlias[];
  facts: MockFact[];
}

interface MockRelationship {
  id: string;
  sourceEntityId: string;
  targetEntityId: string;
  relationKind: string;
  label: string;
  inverseLabel: string | null;
  direction: EntityRelationship["direction"];
  frame: EntityRelationship["frame"];
  timeline: string | null;
  validFrom: string | null;
  validTo: string | null;
  confidence: number | null;
  origin: EntityRelationship["origin"];
  reviewStatus: EntityRelationship["reviewStatus"];
  reviewNote: string;
  createdAt: string;
  updatedAt: string;
  reviewedAt: string | null;
  archivedAt: string | null;
  evidence: MockFactEvidence[];
}

interface MockNarrativeFrame {
  id: string;
  parentId: string | null;
  label: string;
  normalizedLabel: string;
  kind: NarrativeFrame["kind"];
  description: string;
  sortOrder: number;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
}

interface MockNarrativeTimeline {
  id: string;
  parentId: string | null;
  label: string;
  normalizedLabel: string;
  kind: NarrativeTimeline["kind"];
  description: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
}

interface MockScene {
  id: string;
  documentId: string;
  revisionId: string;
  startBlock: number;
  endBlock: number;
  title: string;
  summary: string;
  frameId: string;
  timelineId: string | null;
  locationEntityId: string | null;
  storyOrder: number | null;
  revealOrder: number | null;
  manuscriptOrder: number | null;
  reviewStatus: Scene["reviewStatus"];
  reviewNote: string;
  createdAt: string;
  updatedAt: string;
  reviewedAt: string | null;
  archivedAt: string | null;
  participantEntityIds: string[];
}

interface MockEvent {
  id: string;
  title: string;
  summary: string;
  frameId: string;
  timelineId: string | null;
  locationEntityId: string | null;
  timeLabel: string | null;
  validFrom: string | null;
  validTo: string | null;
  storyOrder: number | null;
  revealOrder: number | null;
  manuscriptOrder: number | null;
  reviewStatus: NarrativeEvent["reviewStatus"];
  reviewNote: string;
  createdAt: string;
  updatedAt: string;
  reviewedAt: string | null;
  archivedAt: string | null;
  participantEntityIds: string[];
  sceneIds: string[];
  evidence: MockFactEvidence[];
}

interface MockWorldProfile {
  id: string;
  entityId: string;
  kind: WorldProfileKind;
  parentEntityId: string | null;
  seatEntityId: string | null;
  summary: string;
  details: string;
  foundedLabel: string | null;
  dissolvedLabel: string | null;
  reviewStatus: WorldProfile["reviewStatus"];
  reviewNote: string;
  createdAt: string;
  updatedAt: string;
  reviewedAt: string | null;
  archivedAt: string | null;
  evidence: MockFactEvidence[];
}

interface MockMentionCandidate {
  entityId: string;
  matchKind: "name" | "alias";
}

interface MockMention {
  id: string;
  documentId: string;
  revisionId: string;
  blockIndex: number;
  charStart: number;
  charEnd: number;
  surface: string;
  normalizedSurface: string;
  excerpt: string;
  excerptStart: number;
  status: EntityMention["status"];
  confirmedEntityId: string | null;
  reviewNote: string;
  createdAt: string;
  reviewedAt: string | null;
  candidates: MockMentionCandidate[];
}

interface MockEditorialSignal {
  id: string;
  documentId: string;
  revisionId: string;
  blockId: string;
  blockIndex: number;
  charStart: number;
  charEnd: number;
  rule: EditorialSignalRule;
  detail: string;
  excerpt: string;
  status: EditorialSignalStatus;
  createdAt: string;
  updatedAt: string;
  reviewedAt: string | null;
}

interface MockProject {
  id: string;
  name: string;
  path: string;
  schemaVersion: number;
  databaseSchemaVersion: number;
  createdAt: string;
  updatedAt: string;
  lastOpenedAt: string;
  listed: boolean;
  projectArchived: boolean;
  books: BookSummary[];
  documents: DocumentSummary[];
  archived: ArchivedDocumentSummary[];
  revisions: Record<string, RevisionSummary[]>;
  revisionContent: Record<string, string>;
  snapshots: Record<string, SnapshotSummary[]>;
  drafts: Record<string, MockDraft>;
  entities: MockEntity[];
  relationships: MockRelationship[];
  narrativeFrames: MockNarrativeFrame[];
  narrativeTimelines: MockNarrativeTimeline[];
  scenes: MockScene[];
  events: MockEvent[];
  worldProfiles: MockWorldProfile[];
  characterProfiles: MockCharacterProfile[];
  characterStates: MockCharacterState[];
  characterKnowledge: MockCharacterKnowledge[];
  worldTransitions: MockWorldTransition[];
  worldRules: MockWorldRule[];
  socialResponses: MockSocialResponse[];
  meaningRecords: MockMeaningRecord[];
  researchSources: MockResearchSource[];
  researchNotes: MockResearchNote[];
  publicationSettings: PublicationSettings | null;
  visualAssets: MockVisualAsset[];
  visualAssetContents: Record<string, MockVisualAssetContent>;
  visualBoards: MockVisualBoard[];
  locationMapPlacements: MockLocationMapPlacement[];
  readerReveals: MockReaderReveal[];
  styleProfile: ProjectStyleProfile | null;
  mentions: MockMention[];
  sceneProposals: SceneEventProposal[];
  eventProposals: SceneEventProposal[];
  dialogueAttributions: DialogueAttribution[];
  continuityFindings: MockContinuityFinding[];
  editorialSignals: MockEditorialSignal[];
  localAssistantPermission: { allowed: boolean; updatedAt: string } | null;
  intelligenceRuns: MockIntelligenceRun[];
  intelligenceSuggestions: MockIntelligenceSuggestion[];
  advisoryNotes: AdvisoryNote[];
}

interface MockState {
  version: 1;
  currentId: string | null;
  projects: MockProject[];
  localAssistantSettings: LocalAssistantSettings;
}

function now(): string {
  return new Date().toISOString();
}

function id(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (character) =>
    (Number(character) ^ (Math.floor(Math.random() * 16) >> (Number(character) / 4))).toString(16),
  );
}

function hashContent(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function contentWordCount(contentJson: string): number {
  return countWordsInDocument(parseEditorDocument(contentJson));
}

function sameContent(left: string, right: string): boolean {
  try {
    return JSON.stringify(JSON.parse(left)) === JSON.stringify(JSON.parse(right));
  } catch {
    return left === right;
  }
}

function importTitle(path: string): string {
  const name = path.split(/[\\/]/).pop() ?? "Imported manuscript";
  return name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ") || "Imported manuscript";
}

function buildDocument(paragraphs: string[]): string {
  return JSON.stringify({
    type: "doc",
    content: paragraphs.map((text) => ({
      type: "paragraph",
      content: text ? [{ type: "text", text }] : [],
    })),
  });
}

function seedMockStoryGraph(
  project: MockProject,
  timestamp: string,
): { harbourId: string; boatId: string; cartographerId: string; officeId: string } {
  const entity = (
    entityId: string,
    name: string,
    kind: EntityKind,
    description: string,
  ): MockEntity => ({
    id: entityId,
    kind,
    name,
    description,
    status: "active",
    createdAt: timestamp,
    updatedAt: timestamp,
    archivedAt: null,
    aliases: [
      {
        id: id(),
        entityId,
        name,
        isPrimary: true,
        createdAt: timestamp,
      },
    ],
    facts: [],
  });
  project.entities.push(
    entity(
      STORY_GRAPH_IDS.cartographer,
      "Ivo Marrow",
      "character",
      "Mara's father, a mapmaker. He drew the coastline from memory and left the inland road off every map.",
    ),
    entity(
      STORY_GRAPH_IDS.boat,
      "The Salt Boat",
      "object",
      "The boat found keel up in the eelgrass, its old name still legible beneath a decade of salt.",
    ),
    entity(
      STORY_GRAPH_IDS.harbour,
      "Saltmere",
      "location",
      "The harbour village where every map in the house is wrong in the same place.",
    ),
    entity(
      STORY_GRAPH_IDS.office,
      "The Harbour Office",
      "organization",
      "Keeps the survey records that leave the inland road off the map.",
    ),
    entity(
      STORY_GRAPH_IDS.inlandRoad,
      "The Inland Road",
      "location",
      "The road inland that the survey maps leave off. It curves toward a village that no longer exists.",
    ),
  );
  const relationship = (
    relationshipId: string,
    sourceEntityId: string,
    targetEntityId: string,
    relationKind: string,
    label: string,
    inverseLabel: string,
  ): MockRelationship => ({
    id: relationshipId,
    sourceEntityId,
    targetEntityId,
    relationKind,
    label,
    inverseLabel,
    direction: "directed",
    frame: "objective",
    timeline: null,
    validFrom: null,
    validTo: null,
    confidence: null,
    origin: "author",
    reviewStatus: "unreviewed",
    reviewNote: "",
    createdAt: timestamp,
    updatedAt: timestamp,
    reviewedAt: null,
    archivedAt: null,
    evidence: [],
  });
  project.relationships.push(
    relationship(
      STORY_GRAPH_IDS.built,
      STORY_GRAPH_IDS.cartographer,
      STORY_GRAPH_IDS.boat,
      "creator",
      "built",
      "built by",
    ),
    relationship(
      STORY_GRAPH_IDS.moored,
      STORY_GRAPH_IDS.boat,
      STORY_GRAPH_IDS.harbour,
      "location",
      "moored at",
      "moors",
    ),
    relationship(
      STORY_GRAPH_IDS.oversees,
      STORY_GRAPH_IDS.office,
      STORY_GRAPH_IDS.harbour,
      "authority",
      "oversees",
      "overseen by",
    ),
    relationship(
      STORY_GRAPH_IDS.employed,
      STORY_GRAPH_IDS.office,
      STORY_GRAPH_IDS.cartographer,
      "employment",
      "employed",
      "employed by",
    ),
  );
  return {
    harbourId: STORY_GRAPH_IDS.harbour,
    boatId: STORY_GRAPH_IDS.boat,
    cartographerId: STORY_GRAPH_IDS.cartographer,
    officeId: STORY_GRAPH_IDS.office,
  };
}

function seedProject(): MockProject {
  const createdAt = new Date(Date.now() - 1000 * 60 * 60 * 30).toISOString();
  const chapterOneId = id();
  const chapterTwoId = id();
  const chapterThreeId = id();
  const bookId = id();
  const projectId = id();
  const opening = buildDocument([
    "The tide went out at dawn and did not come back.",
    "Mara found the boat where the gulls had left it, keel up in the eelgrass, its name still legible beneath a decade of salt: The Cartographer's Daughter.",
    "She had come home to bury her father. The sea, apparently, had other plans.",
  ]);
  const second = buildDocument([
    "Every map in the house was wrong in the same place.",
    "Her father had drawn the coastline from memory, and memory, like any good liar, had improved the story. The harbour was wider. The reef was closer. The road inland curved toward a village that no longer existed.",
    "Mara set the map against the window and traced the missing road with one finger.",
  ]);
  const third = buildDocument([
    "By evening the wind had turned, and with it the house.",
    "Doors opened by themselves. The kettle sang in a key her father used to whistle. Somewhere below the floorboards, water moved through a channel no survey had ever recorded.",
  ]);

  const revisions: Record<string, RevisionSummary[]> = {};
  const revisionContent: Record<string, string> = {};
  const documents: DocumentSummary[] = [];
  const chapters = [
    { id: chapterOneId, title: "The Salt Road", content: opening, position: 0 },
    { id: chapterTwoId, title: "A Map of Small Lies", content: second, position: 1 },
    { id: chapterThreeId, title: "What the Tide Left", content: third, position: 2 },
  ];

  for (const chapter of chapters) {
    const revisionId = id();
    const words = contentWordCount(chapter.content);
    revisions[chapter.id] = [
      {
        id: revisionId,
        documentId: chapter.id,
        revisionNumber: 1,
        wordCount: words,
        reason: "manual",
        contentHash: hashContent(chapter.content),
        createdAt: new Date(Date.now() - 1000 * 60 * 60 * 20).toISOString(),
        isCurrent: true,
      },
    ];
    revisionContent[revisionId] = chapter.content;
    documents.push({
      id: chapter.id,
      bookId,
      parentId: null,
      kind: "chapter",
      title: chapter.title,
      position: chapter.position,
      wordCount: words,
      updatedAt: createdAt,
    });
  }

  const openingRevision = revisions[chapterOneId]?.[0];
  const project: MockProject = {
    id: projectId,
    name: "The Cartographer's Daughter",
    path: `${DEFAULT_PARENT}/The Cartographer's Daughter`,
    schemaVersion: 1,
    databaseSchemaVersion: 28,
    createdAt,
    updatedAt: createdAt,
    lastOpenedAt: createdAt,
    listed: true,
    projectArchived: false,
    books: [
      {
        id: bookId,
        title: "Book One",
        position: 0,
        createdAt,
        updatedAt: createdAt,
      },
    ],
    documents,
    archived: [],
    revisions,
    revisionContent,
    snapshots: openingRevision
      ? {
          [chapterOneId]: [
            {
              id: id(),
              documentId: chapterOneId,
              name: "Opening image",
              revisionId: openingRevision.id,
              revisionNumber: 1,
              wordCount: openingRevision.wordCount,
              createdAt: new Date(Date.now() - 1000 * 60 * 60 * 10).toISOString(),
            },
          ],
        }
      : {},
    drafts: {},
    entities: [],
    relationships: [],
    narrativeFrames: [],
    narrativeTimelines: [],
    scenes: [],
    events: [],
    worldProfiles: [],
    characterProfiles: [],
    characterStates: [],
    characterKnowledge: [],
    worldTransitions: [],
    worldRules: [],
    socialResponses: [],
    meaningRecords: [],
    researchSources: [],
    researchNotes: [],
    publicationSettings: null,
    visualAssets: [],
    visualAssetContents: {},
    visualBoards: [],
    locationMapPlacements: [],
    readerReveals: [],
    styleProfile: null,
    mentions: [],
    sceneProposals: [],
    eventProposals: [],
    dialogueAttributions: [],
    continuityFindings: [],
    editorialSignals: [],
    localAssistantPermission: null,
    intelligenceRuns: [],
    intelligenceSuggestions: [],
    advisoryNotes: [],
  };
  ensureMockNarrativeDefaults(project);
  seedMockVisualAssets(project);
  const storyGraph = seedMockStoryGraph(project, createdAt);
  const frame = project.narrativeFrames.find((entry) => entry.isDefault);
  if (frame && openingRevision) {
    const timestamp = new Date(Date.now() - 1000 * 60 * 60 * 8).toISOString();
    const scene: MockScene = {
      id: id(),
      documentId: chapterOneId,
      revisionId: openingRevision.id,
      startBlock: 0,
      endBlock: 2,
      title: "The return",
      summary: "Mara comes home and finds the boat.",
      frameId: frame.id,
      timelineId: null,
      locationEntityId: storyGraph.harbourId,
      storyOrder: 1,
      revealOrder: 1,
      manuscriptOrder: 1,
      reviewStatus: "unreviewed",
      reviewNote: "",
      createdAt: timestamp,
      updatedAt: timestamp,
      reviewedAt: null,
      archivedAt: null,
      participantEntityIds: [],
    };
    project.scenes.push(scene);
    project.events.push({
      id: id(),
      title: "The boat returns",
      summary: "The sea gives back the Cartographer's Daughter.",
      frameId: frame.id,
      timelineId: null,
      locationEntityId: storyGraph.harbourId,
      timeLabel: "Dawn",
      validFrom: null,
      validTo: null,
      storyOrder: 1,
      revealOrder: 1,
      manuscriptOrder: 1,
      reviewStatus: "unreviewed",
      reviewNote: "",
      createdAt: timestamp,
      updatedAt: timestamp,
      reviewedAt: null,
      archivedAt: null,
      participantEntityIds: [],
      sceneIds: [scene.id],
      evidence: [],
    });
    seedMockResearch(project, {
      documentId: chapterOneId,
      entityId: storyGraph.harbourId,
      sceneId: scene.id,
      timestamp,
    });
  }
  seedMockVisualBoards(project);
  seedMockLocationMap(project);
  return project;
}

function initialState(): MockState {
  return {
    version: 1,
    currentId: null,
    projects: [seedProject()],
    localAssistantSettings: defaultLocalAssistantSettings(),
  };
}

function loadState(): MockState {
  try {
    migrateLegacyStorage();
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return initialState();
    const parsed = JSON.parse(stored) as MockState;
    if (parsed.version !== 1 || !Array.isArray(parsed.projects)) return initialState();
    parsed.localAssistantSettings =
      parsed.localAssistantSettings ?? defaultLocalAssistantSettings();
    for (const project of parsed.projects) {
      project.archived ??= [];
      project.entities ??= [];
      project.relationships ??= [];
      project.narrativeFrames ??= [];
      project.narrativeTimelines ??= [];
      project.scenes ??= [];
      project.events ??= [];
      project.worldProfiles ??= [];
      project.characterProfiles ??= [];
      project.characterStates ??= [];
      project.characterKnowledge ??= [];
      project.worldTransitions ??= [];
      project.worldRules ??= [];
      project.socialResponses ??= [];
      project.meaningRecords ??= [];
      migrateMockResearch(project);
      migrateMockPublication(project);
      project.readerReveals ??= [];
      project.styleProfile ??= null;
      project.mentions ??= [];
      project.sceneProposals ??= [];
      project.eventProposals ??= [];
      project.dialogueAttributions ??= [];
      project.continuityFindings ??= [];
      project.editorialSignals ??= [];
      project.projectArchived ??= false;
      ensureMockNarrativeDefaults(project);
      migrateMockVisualAssets(project);
      migrateMockVisualBoards(project);
      migrateMockLocationMap(project);
      project.advisoryNotes ??= [];
      migrateMockLocalAssistant(project);
      project.databaseSchemaVersion = Math.max(project.databaseSchemaVersion ?? 23, 28);
    }
    return parsed;
  } catch {
    return initialState();
  }
}

function narrativeName(value: string): string {
  return value.trim().split(/\s+/).join(" ");
}

function normalizedNarrativeName(value: string): string {
  return narrativeName(value).toLocaleLowerCase();
}

function relationshipKind(value: string): string {
  const kind = value.trim().toLocaleLowerCase().split(/\s+/).join("_");
  if (!kind) throw new IpcError("validation_error", "Give this relationship a kind.");
  if (kind.length > 64) {
    throw new IpcError("validation_error", "Relationship kinds must be 64 characters or fewer.");
  }
  if (!/^[a-z0-9_-]+$/.test(kind)) {
    throw new IpcError(
      "validation_error",
      "Use letters, numbers, hyphens, or underscores for the relationship kind.",
    );
  }
  return kind;
}

const STYLE_POINTS_OF_VIEW: PointOfView[] = [
  "first",
  "second",
  "third_limited",
  "third_omniscient",
  "multiple",
  "other",
];
const STYLE_TENSES: NarrativeTense[] = ["past", "present", "future", "mixed"];
const STYLE_DISTANCES: NarrativeDistance[] = ["intimate", "close", "balanced", "distant", "varied"];

function styleLine(value: string, field: string, max: number): string {
  const line = value.trim();
  if (!line) throw new IpcError("validation_error", `${field} is required.`);
  if (line.length > max) {
    throw new IpcError("validation_error", `${field} must be ${max} characters or fewer.`);
  }
  if ([...line].some((character) => /\p{Cc}/u.test(character))) {
    throw new IpcError("validation_error", `${field} must not contain control characters.`);
  }
  return line;
}

function styleText(value: string, field: string): string {
  const text = value.trim();
  if (text.length > 4_000) {
    throw new IpcError("validation_error", `${field} must be 4000 characters or fewer.`);
  }
  if (
    [...text].some(
      (character) => /\p{Cc}/u.test(character) && character !== "\n" && character !== "\t",
    )
  ) {
    throw new IpcError("validation_error", `${field} must not contain control characters.`);
  }
  return text;
}

function styleGenres(values: string[]): string[] {
  const genres: string[] = [];
  for (const value of values) {
    const label = value.trim();
    if (!label) continue;
    if (label.length > 60) {
      throw new IpcError("validation_error", "Each genre must be 60 characters or fewer.");
    }
    if ([...label].some((character) => /\p{Cc}/u.test(character))) {
      throw new IpcError("validation_error", "A genre must not contain control characters.");
    }
    if (!genres.some((existing) => existing.toLocaleLowerCase() === label.toLocaleLowerCase())) {
      genres.push(label);
    }
  }
  if (genres.length > 12) {
    throw new IpcError("validation_error", "Use at most 12 genres.");
  }
  return genres;
}

function narrativeLabel(value: string): string {
  const label = narrativeName(value);
  if (!label) throw new IpcError("validation_error", "Give this structure a label.");
  if (label.length > 200) {
    throw new IpcError("validation_error", "Labels must be 200 characters or fewer.");
  }
  if ([...label].some((character) => /\p{Cc}/u.test(character))) {
    throw new IpcError("validation_error", "Labels must not contain control characters.");
  }
  return label;
}

function frameLabel(kind: NarrativeFrame["kind"]): string {
  switch (kind) {
    case "narrator":
      return "Narrator";
    case "character":
      return "Character account";
    case "legend":
      return "Legend";
    case "dream":
      return "Dream";
    case "vision":
      return "Vision";
    case "hypothetical":
      return "Hypothetical";
    case "forged":
      return "Forged account";
    case "embedded":
      return "Embedded story";
    case "readerInference":
      return "Reader inference";
    case "unresolved":
      return "Unresolved";
    default:
      return "Outer frame";
  }
}

function ensureMockNarrativeDefaults(project: MockProject): void {
  project.narrativeFrames ??= [];
  project.narrativeTimelines ??= [];
  const activeFrames = project.narrativeFrames.filter((frame) => !frame.archivedAt);
  let defaultFrame = activeFrames.find((frame) => frame.isDefault);
  if (!defaultFrame) {
    defaultFrame =
      activeFrames.find((frame) => !frame.parentId && frame.kind === "objective") ?? undefined;
    if (defaultFrame) {
      defaultFrame.isDefault = true;
      defaultFrame.updatedAt = now();
    } else {
      const timestamp = now();
      defaultFrame = {
        id: id(),
        parentId: null,
        label: "Outer frame",
        normalizedLabel: "outer frame",
        kind: "objective",
        description: "",
        sortOrder: 0,
        isDefault: true,
        createdAt: timestamp,
        updatedAt: timestamp,
        archivedAt: null,
      };
      project.narrativeFrames.push(defaultFrame);
    }
  }

  const legacyKinds = new Set<NarrativeFrame["kind"]>();
  for (const entity of project.entities) {
    for (const fact of entity.facts) legacyKinds.add(fact.frame);
  }
  for (const relationship of project.relationships) legacyKinds.add(relationship.frame);
  for (const kind of legacyKinds) {
    if (kind === "objective") continue;
    const exists = project.narrativeFrames.some(
      (frame) => !frame.archivedAt && frame.parentId === defaultFrame.id && frame.kind === kind,
    );
    if (exists) continue;
    const timestamp = now();
    const label = frameLabel(kind);
    project.narrativeFrames.push({
      id: id(),
      parentId: defaultFrame.id,
      label,
      normalizedLabel: label.toLocaleLowerCase(),
      kind,
      description: "",
      sortOrder: project.narrativeFrames.filter(
        (frame) => !frame.archivedAt && frame.parentId === defaultFrame.id,
      ).length,
      isDefault: false,
      createdAt: timestamp,
      updatedAt: timestamp,
      archivedAt: null,
    });
  }

  const legacyTimelines = new Set<string>();
  for (const entity of project.entities) {
    for (const fact of entity.facts) {
      if (fact.timeline?.trim()) legacyTimelines.add(narrativeName(fact.timeline));
    }
  }
  for (const relationship of project.relationships) {
    if (relationship.timeline?.trim()) legacyTimelines.add(narrativeName(relationship.timeline));
  }
  for (const label of legacyTimelines) {
    const exists = project.narrativeTimelines.some(
      (timeline) =>
        !timeline.archivedAt &&
        !timeline.parentId &&
        timeline.normalizedLabel === label.toLocaleLowerCase(),
    );
    if (exists) continue;
    const timestamp = now();
    project.narrativeTimelines.push({
      id: id(),
      parentId: null,
      label,
      normalizedLabel: label.toLocaleLowerCase(),
      kind: "story",
      description: "",
      sortOrder: project.narrativeTimelines.filter(
        (timeline) => !timeline.archivedAt && !timeline.parentId,
      ).length,
      createdAt: timestamp,
      updatedAt: timestamp,
      archivedAt: null,
    });
  }
}

function activeMockFrame(project: MockProject, frameId: string): MockNarrativeFrame {
  const frame = project.narrativeFrames.find((entry) => entry.id === frameId && !entry.archivedAt);
  if (!frame) {
    throw new IpcError(
      "validation_error",
      "That narrative frame no longer exists in this project.",
    );
  }
  return frame;
}

function activeMockTimeline(project: MockProject, timelineId: string): MockNarrativeTimeline {
  const timeline = project.narrativeTimelines.find(
    (entry) => entry.id === timelineId && !entry.archivedAt,
  );
  if (!timeline) {
    throw new IpcError(
      "validation_error",
      "That narrative timeline no longer exists in this project.",
    );
  }
  return timeline;
}

function activeMockScene(project: MockProject, sceneId: string): MockScene {
  const scene = project.scenes.find((entry) => entry.id === sceneId && !entry.archivedAt);
  if (!scene) {
    throw new IpcError("validation_error", "That scene no longer exists in this project.");
  }
  return scene;
}

function activeMockEvent(project: MockProject, eventId: string): MockEvent {
  const event = project.events.find((entry) => entry.id === eventId && !entry.archivedAt);
  if (!event) {
    throw new IpcError("validation_error", "That event no longer exists in this project.");
  }
  return event;
}

function activeMockWorldProfile(project: MockProject, profileId: string): MockWorldProfile {
  const profile = project.worldProfiles.find(
    (entry) => entry.id === profileId && !entry.archivedAt,
  );
  if (!profile) {
    throw new IpcError("validation_error", "That world profile no longer exists in this project.");
  }
  return profile;
}

function worldProfileKind(entity: MockEntity): WorldProfileKind {
  if (entity.kind === "location" || entity.kind === "organization") return entity.kind;
  throw new IpcError(
    "validation_error",
    "World profiles belong only to locations and organizations.",
  );
}

function validateWorldProfileRelations(
  project: MockProject,
  entityId: string,
  kind: WorldProfileKind,
  parentEntityId: string | null,
  seatEntityId: string | null,
): void {
  if (parentEntityId) {
    if (parentEntityId === entityId) {
      throw new IpcError("validation_error", "A world profile cannot be its own parent.");
    }
    const parent = project.entities.find(
      (entry) => entry.id === parentEntityId && entry.status === "active",
    );
    if (!parent) {
      throw new IpcError("validation_error", "Choose an active parent from this project.");
    }
    if (parent.kind !== kind) {
      throw new IpcError("validation_error", "The parent must be the same kind as this profile.");
    }
    const seen = new Set<string>([entityId]);
    let current: string | null = parentEntityId;
    while (current) {
      if (seen.has(current)) {
        throw new IpcError("validation_error", "World profile parents cannot form a cycle.");
      }
      seen.add(current);
      const profile = project.worldProfiles.find(
        (entry) => entry.entityId === current && !entry.archivedAt,
      );
      current = profile?.parentEntityId ?? null;
    }
  }
  if (seatEntityId) {
    if (kind !== "organization") {
      throw new IpcError("validation_error", "Only organizations can have a seat.");
    }
    const seat = project.entities.find(
      (entry) => entry.id === seatEntityId && entry.status === "active",
    );
    if (!seat || seat.kind !== "location") {
      throw new IpcError("validation_error", "The seat must be an active location.");
    }
  }
}

function worldDetails(value: string | null | undefined): string {
  const details = value?.trim() ?? "";
  if (details.length > 20_000) {
    throw new IpcError(
      "validation_error",
      "World profile details must be 20000 characters or fewer.",
    );
  }
  if ([...details].some((character) => /\p{Cc}/u.test(character) && !"\n\t".includes(character))) {
    throw new IpcError(
      "validation_error",
      "The world profile details contain unsupported control characters.",
    );
  }
  return details;
}

function assertUniqueFrameLabel(
  project: MockProject,
  parentId: string | null,
  label: string,
  excludeId?: string,
): void {
  const normalized = label.toLocaleLowerCase();
  const exists = project.narrativeFrames.some(
    (frame) =>
      !frame.archivedAt &&
      frame.id !== excludeId &&
      (frame.parentId ?? null) === parentId &&
      frame.normalizedLabel === normalized,
  );
  if (exists) {
    throw new IpcError("validation_error", "A frame with this label already exists at this level.");
  }
}

function assertUniqueTimelineLabel(
  project: MockProject,
  parentId: string | null,
  label: string,
  excludeId?: string,
): void {
  const normalized = label.toLocaleLowerCase();
  const exists = project.narrativeTimelines.some(
    (timeline) =>
      !timeline.archivedAt &&
      timeline.id !== excludeId &&
      (timeline.parentId ?? null) === parentId &&
      timeline.normalizedLabel === normalized,
  );
  if (exists) {
    throw new IpcError(
      "validation_error",
      "A timeline with this label already exists at this level.",
    );
  }
}

function assertNoFrameCycle(project: MockProject, frameId: string, parentId: string): void {
  let cursor: string | null = parentId;
  while (cursor) {
    if (cursor === frameId) {
      throw new IpcError("validation_error", "A frame cannot be its own ancestor.");
    }
    cursor = project.narrativeFrames.find((frame) => frame.id === cursor)?.parentId ?? null;
  }
}

function assertNoTimelineCycle(project: MockProject, timelineId: string, parentId: string): void {
  let cursor: string | null = parentId;
  while (cursor) {
    if (cursor === timelineId) {
      throw new IpcError("validation_error", "A timeline cannot be its own ancestor.");
    }
    cursor =
      project.narrativeTimelines.find((timeline) => timeline.id === cursor)?.parentId ?? null;
  }
}

function mockNarrativeStructure(project: MockProject): NarrativeStructure {
  ensureMockNarrativeDefaults(project);
  const frames = project.narrativeFrames
    .filter((frame) => !frame.archivedAt)
    .sort(
      (left, right) => left.sortOrder - right.sortOrder || left.label.localeCompare(right.label),
    )
    .map((frame) => ({ ...frame }));
  const timelines = project.narrativeTimelines
    .filter((timeline) => !timeline.archivedAt)
    .sort(
      (left, right) => left.sortOrder - right.sortOrder || left.label.localeCompare(right.label),
    )
    .map((timeline) => ({ ...timeline }));
  const defaultFrame = frames.find((frame) => frame.isDefault);
  if (!defaultFrame) {
    throw new IpcError("validation_error", "This project has no active default frame.");
  }
  return { frames, timelines, defaultFrameId: defaultFrame.id };
}

function relationshipLabel(value: string): string {
  const label = narrativeName(value);
  if (!label) throw new IpcError("validation_error", "Give this relationship a label.");
  if (label.length > 160) {
    throw new IpcError("validation_error", "Relationship labels must be 160 characters or fewer.");
  }
  return label;
}

function blockTextAt(contentJson: string, index: number): string | null {
  const block = parseEditorDocument(contentJson).content?.[index];
  if (!block) return null;
  const text = nodeText(block).trim();
  return text || null;
}

const MOCK_CLICHE_PHRASES = [
  "at the end of the day",
  "in the nick of time",
  "a chill ran down",
  "heart skipped a beat",
  "time stood still",
  "as luck would have it",
  "calm before the storm",
  "light as a feather",
  "like a ton of bricks",
  "every fiber of",
  "little did they know",
  "only time will tell",
  "a testament to",
  "in the blink of an eye",
  "without a shadow of a doubt",
  "at a loss for words",
  "cold as ice",
  "as old as time",
  "a sigh of relief",
  "sent shivers down",
  "blood ran cold",
  "heart pounded in",
  "the air was thick with tension",
  "a single tear rolled down",
];

function findMockPhraseMatch(text: string, phrase: string): { start: number; end: number } | null {
  const lower = text.toLocaleLowerCase();
  let from = 0;
  while (from <= lower.length) {
    const at = lower.indexOf(phrase, from);
    if (at < 0) return null;
    const before = at > 0 ? text[at - 1] : "";
    const after = text[at + phrase.length] ?? "";
    if (!/[\p{L}\p{N}]/u.test(before) && !/[\p{L}\p{N}]/u.test(after)) {
      return { start: at, end: at + phrase.length };
    }
    from = at + 1;
  }
  return null;
}

function mockRepeatedPhrases(blocks: Array<{ index: number; text: string }>) {
  const phrases = new Map<
    string,
    {
      paragraphs: Set<number>;
      firstBlockIndex: number;
      firstStart: number;
      firstEnd: number;
      firstExcerpt: string;
    }
  >();
  for (const block of blocks) {
    const tokens: Array<{ word: string; start: number; end: number }> = [];
    const pattern = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu;
    for (const match of block.text.matchAll(pattern)) {
      tokens.push({
        word: match[0].toLocaleLowerCase(),
        start: match.index ?? 0,
        end: (match.index ?? 0) + match[0].length,
      });
    }
    const seen = new Set<string>();
    for (let index = 0; index + 4 <= tokens.length; index += 1) {
      const window = tokens.slice(index, index + 4);
      if (!window.some((token) => [...token.word].length >= 4)) continue;
      const phrase = window.map((token) => token.word).join(" ");
      if (seen.has(phrase)) continue;
      seen.add(phrase);
      const start = window[0]!.start;
      const end = window[3]!.end;
      let entry = phrases.get(phrase);
      if (!entry) {
        const excerpt = block.text.slice(start, Math.min(end, start + 240));
        entry = {
          paragraphs: new Set(),
          firstBlockIndex: block.index,
          firstStart: start,
          firstEnd: end,
          firstExcerpt: end - start > 240 ? `${excerpt}…` : excerpt,
        };
        phrases.set(phrase, entry);
      }
      entry.paragraphs.add(block.index);
    }
  }
  return [...phrases.entries()]
    .filter(([, entry]) => entry.paragraphs.size >= 3)
    .sort(
      ([leftPhrase, left], [rightPhrase, right]) =>
        right.paragraphs.size - left.paragraphs.size ||
        left.firstBlockIndex - right.firstBlockIndex ||
        left.firstStart - right.firstStart ||
        leftPhrase.localeCompare(rightPhrase),
    )
    .slice(0, 8)
    .map(([phrase, entry]) => ({ phrase, ...entry }));
}

function rawBlockTextAt(contentJson: string, index: number): string | null {
  const block = parseEditorDocument(contentJson).content?.[index];
  return block ? nodeText(block) : null;
}

interface MockMentionPattern {
  entityId: string;
  text: string;
  matchKind: "name" | "alias";
}

interface MockMentionMatch {
  charStart: number;
  charEnd: number;
  surface: string;
  normalizedSurface: string;
  excerpt: string;
  excerptStart: number;
  candidates: MockMentionCandidate[];
}

function normalizeMentionText(value: string): {
  chars: string[];
  text: string;
  map: number[];
  original: string[];
} {
  const original = [...value];
  const chars: string[] = [];
  const map: number[] = [];
  let lastWasSpace = false;
  original.forEach((character, index) => {
    if (/\s/u.test(character)) {
      if (chars.length > 0 && !lastWasSpace) {
        chars.push(" ");
        map.push(index);
        lastWasSpace = true;
      }
      return;
    }
    for (const lower of character.toLocaleLowerCase()) {
      chars.push(lower);
      map.push(index);
    }
    lastWasSpace = false;
  });
  map.push(original.length);
  return { chars, text: chars.join(""), map, original };
}

function mockMentionPatterns(project: MockProject): MockMentionPattern[] {
  const patterns: MockMentionPattern[] = [];
  const seen = new Set<string>();
  for (const entity of project.entities.filter((entry) => entry.status === "active")) {
    const values: Array<[string, "name" | "alias"]> = [
      [entity.name, "name"],
      ...entity.aliases.map((alias): [string, "alias"] => [alias.name, "alias"]),
    ];
    for (const [value, matchKind] of values) {
      const normalized = normalizeMentionText(value).text.trim();
      const key = `${matchKind}:${normalized}`;
      if (!normalized || normalized.length > 800 || seen.has(key)) continue;
      seen.add(key);
      patterns.push({ entityId: entity.id, text: normalized, matchKind });
    }
  }
  return patterns;
}

function boundaryIsSafe(chars: string[], start: number, end: number): boolean {
  const isWord = (character: string | undefined) =>
    character !== undefined && /[\p{L}\p{N}]/u.test(character);
  return !isWord(chars[start - 1]) && !isWord(chars[end]);
}

function wholeSourceRange(
  normalized: { chars: string[]; map: number[] },
  start: number,
  length: number,
): boolean {
  const end = start + length;
  if (start > 0 && normalized.map[start] === normalized.map[start - 1]) return false;
  if (end < normalized.chars.length && normalized.map[end] === normalized.map[end - 1]) {
    return false;
  }
  return true;
}

function excerptForMention(
  block: string,
  start: number,
  end: number,
): { text: string; start: number } {
  const chars = [...block];
  let contextStart = Math.max(0, start - 120);
  let contextEnd = Math.min(chars.length, end + 120);
  while (contextStart < start && /\s/u.test(chars[contextStart])) contextStart += 1;
  while (contextEnd > end && /\s/u.test(chars[contextEnd - 1])) contextEnd -= 1;
  const prefix = contextStart > 0 ? "…" : "";
  const suffix = contextEnd < chars.length ? "…" : "";
  return {
    text: `${prefix}${chars.slice(contextStart, contextEnd).join("")}${suffix}`,
    start: prefix.length + start - contextStart,
  };
}

function findMockMentionMatches(text: string, patterns: MockMentionPattern[]): MockMentionMatch[] {
  if (patterns.length === 0) return [];
  const normalized = normalizeMentionText(text);
  const byFirst = new Map<string, MockMentionPattern[]>();
  for (const pattern of patterns) {
    const first = [...pattern.text][0];
    const entries = byFirst.get(first) ?? [];
    entries.push(pattern);
    byFirst.set(first, entries);
  }
  for (const entries of byFirst.values()) {
    entries.sort((left, right) => [...right.text].length - [...left.text].length);
  }
  const matches: MockMentionMatch[] = [];
  let index = 0;
  while (index < normalized.chars.length) {
    const candidates = byFirst.get(normalized.chars[index]);
    if (!candidates) {
      index += 1;
      continue;
    }
    let matchedLength = 0;
    for (const pattern of candidates) {
      const length = [...pattern.text].length;
      if (index + length > normalized.chars.length) continue;
      if (normalized.chars.slice(index, index + length).join("") !== pattern.text) continue;
      if (!wholeSourceRange(normalized, index, length)) continue;
      const start = normalized.map[index];
      const end = normalized.map[index + length - 1] + 1;
      if (!boundaryIsSafe(normalized.original, start, end)) continue;
      matchedLength = length;
      break;
    }
    if (!matchedLength) {
      index += 1;
      continue;
    }
    const matchedText = normalized.chars.slice(index, index + matchedLength).join("");
    const byEntity = new Map<string, "name" | "alias">();
    for (const pattern of candidates) {
      if ([...pattern.text].length !== matchedLength || pattern.text !== matchedText) continue;
      if (!wholeSourceRange(normalized, index, matchedLength)) continue;
      const start = normalized.map[index];
      const end = normalized.map[index + matchedLength - 1] + 1;
      if (!boundaryIsSafe(normalized.original, start, end)) continue;
      const current = byEntity.get(pattern.entityId);
      if (!current || (current === "alias" && pattern.matchKind === "name")) {
        byEntity.set(pattern.entityId, pattern.matchKind);
      }
    }
    const start = normalized.map[index];
    const end = normalized.map[index + matchedLength - 1] + 1;
    const surface = normalized.original.slice(start, end).join("");
    if (surface.trim() && [...surface].length <= 200) {
      const excerpt = excerptForMention(text, start, end);
      matches.push({
        charStart: start,
        charEnd: end,
        surface,
        normalizedSurface: matchedText,
        excerpt: excerpt.text,
        excerptStart: excerpt.start,
        candidates: [...byEntity.entries()]
          .map(([entityId, matchKind]) => ({ entityId, matchKind }))
          .sort((left, right) => left.entityId.localeCompare(right.entityId)),
      });
    }
    index += matchedLength;
  }
  return matches;
}

function mentionStatusFor(candidates: MockMentionCandidate[]): EntityMention["status"] {
  if (candidates.length === 0) return "unresolved";
  return candidates.length === 1 ? "candidate" : "ambiguous";
}

function scanMockMentions(project: MockProject): ScanEntityMentionsResult {
  const patterns = mockMentionPatterns(project);
  const documents = project.documents;
  let blocksScanned = 0;
  let mentionsCreated = 0;
  let mentionsUpdated = 0;
  let mentionsRemoved = 0;
  const started = Date.now();
  for (const document of documents) {
    const revision = project.revisions[document.id]?.[0];
    if (!revision) continue;
    const content = project.revisionContent[revision.id] ?? EMPTY_DOCUMENT_JSON;
    const existing = project.mentions.filter((mention) => mention.revisionId === revision.id);
    const existingByAnchor = new Map(
      existing.map((mention) => [
        `${mention.blockIndex}:${mention.charStart}:${mention.charEnd}`,
        mention,
      ]),
    );
    const matchedAnchors = new Set<string>();
    let blockIndex = 0;
    while (true) {
      const block = rawBlockTextAt(content, blockIndex);
      if (block === null) break;
      if (block.trim()) {
        blocksScanned += 1;
        const found = findMockMentionMatches(block, patterns);
        for (const match of found) {
          const key = `${blockIndex}:${match.charStart}:${match.charEnd}`;
          matchedAnchors.add(key);
          const previous = existingByAnchor.get(key);
          if (previous) {
            if (previous.status === "confirmed" || previous.status === "rejected") continue;
            previous.surface = match.surface;
            previous.normalizedSurface = match.normalizedSurface;
            previous.excerpt = match.excerpt;
            previous.excerptStart = match.excerptStart;
            previous.candidates = match.candidates;
            previous.status = mentionStatusFor(match.candidates);
            mentionsUpdated += 1;
          } else {
            project.mentions.push({
              id: id(),
              documentId: document.id,
              revisionId: revision.id,
              blockIndex,
              charStart: match.charStart,
              charEnd: match.charEnd,
              surface: match.surface,
              normalizedSurface: match.normalizedSurface,
              excerpt: match.excerpt,
              excerptStart: match.excerptStart,
              status: mentionStatusFor(match.candidates),
              confirmedEntityId: null,
              reviewNote: "",
              createdAt: now(),
              reviewedAt: null,
              candidates: match.candidates,
            });
            mentionsCreated += 1;
          }
        }
      }
      blockIndex += 1;
    }
    const obsolete = existing.filter(
      (mention) =>
        mention.status !== "confirmed" &&
        mention.status !== "rejected" &&
        !matchedAnchors.has(`${mention.blockIndex}:${mention.charStart}:${mention.charEnd}`),
    );
    if (obsolete.length > 0) {
      const obsoleteIds = new Set(obsolete.map((mention) => mention.id));
      project.mentions = project.mentions.filter((mention) => !obsoleteIds.has(mention.id));
      mentionsRemoved += obsolete.length;
    }
  }
  const unresolved = project.mentions.filter((mention) => {
    const document = project.documents.find((entry) => entry.id === mention.documentId);
    return (
      mention.status === "unresolved" &&
      document !== undefined &&
      project.revisions[document.id]?.[0]?.id === mention.revisionId
    );
  }).length;
  return {
    documentsScanned: documents.length,
    blocksScanned,
    mentionsCreated,
    mentionsUpdated,
    mentionsRemoved,
    mentionsUnresolved: unresolved,
    skippedArchivedDocuments: project.archived.length,
    scanTimeMs: Date.now() - started,
  };
}

function mockMentionDto(project: MockProject, mention: MockMention): EntityMention {
  const document = project.documents.find((entry) => entry.id === mention.documentId);
  const revision = (project.revisions[mention.documentId] ?? []).find(
    (entry) => entry.id === mention.revisionId,
  );
  return {
    id: mention.id,
    documentId: mention.documentId,
    documentTitle: document?.title ?? "Archived document",
    revisionId: mention.revisionId,
    revisionNumber: revision?.revisionNumber ?? 1,
    blockIndex: mention.blockIndex,
    blockId: `block-${mention.blockIndex}`,
    charStart: mention.charStart,
    charEnd: mention.charEnd,
    surface: mention.surface,
    excerpt: mention.excerpt,
    excerptStart: mention.excerptStart,
    status: mention.status,
    confirmedEntityId: mention.confirmedEntityId,
    reviewNote: mention.reviewNote,
    createdAt: mention.createdAt,
    reviewedAt: mention.reviewedAt,
    candidates: mention.candidates.flatMap((candidate) => {
      const entity = project.entities.find((entry) => entry.id === candidate.entityId);
      if (!entity) return [];
      return [
        {
          entityId: entity.id,
          entityName: entity.name,
          entityKind: entity.kind,
          entityDescription: entity.description,
          matchKind: candidate.matchKind,
          entityArchived: entity.status === "archived",
        },
      ];
    }),
  };
}

function mockMentionList(project: MockProject, input: ListEntityMentionsInput): EntityMentionList {
  const current = project.documents.flatMap((document, order) => {
    const revision = project.revisions[document.id]?.[0];
    if (!revision) return [];
    return project.mentions
      .filter((mention) => mention.revisionId === revision.id)
      .map((mention) => ({ mention, order }));
  });
  const counts = { unresolved: 0, candidate: 0, ambiguous: 0, confirmed: 0, rejected: 0 };
  for (const { mention } of current) {
    if (!input.documentId || mention.documentId === input.documentId) counts[mention.status] += 1;
  }
  const filtered = current
    .filter(({ mention }) => !input.status || mention.status === input.status)
    .filter(({ mention }) => !input.documentId || mention.documentId === input.documentId)
    .sort(
      (left, right) =>
        left.order - right.order ||
        left.mention.blockIndex - right.mention.blockIndex ||
        left.mention.charStart - right.mention.charStart ||
        left.mention.id.localeCompare(right.mention.id),
    );
  const limit = Math.min(100, Math.max(1, input.limit ?? 50));
  const offset = Math.max(0, input.offset ?? 0);
  return {
    items: filtered
      .slice(offset, offset + limit)
      .map(({ mention }) => mockMentionDto(project, mention)),
    total: filtered.length,
    limit,
    offset,
    counts,
  };
}

function narrativeTitle(value: string, field: string): string {
  const title = narrativeName(value);
  if (!title) throw new IpcError("validation_error", `Give this ${field} a title.`);
  if (title.length > 200) {
    throw new IpcError("validation_error", `${field} titles must be 200 characters or fewer.`);
  }
  if ([...title].some((character) => /\p{Cc}/u.test(character))) {
    throw new IpcError("validation_error", `${field} titles must not contain control characters.`);
  }
  return title;
}

function narrativeSummary(value: string | null | undefined, field: string): string {
  const summary = value?.trim() ?? "";
  if (summary.length > 4_000) {
    throw new IpcError("validation_error", `${field} summaries must be 4000 characters or fewer.`);
  }
  if ([...summary].some((character) => /\p{Cc}/u.test(character) && !"\n\t".includes(character))) {
    throw new IpcError("validation_error", `The ${field} summary contains unsupported characters.`);
  }
  return summary;
}

function optionalLine(value: string | null | undefined, label: string): string | null {
  const line = value?.trim() ?? "";
  if (line.length > 200) {
    throw new IpcError("validation_error", `${label} must be 200 characters or fewer.`);
  }
  return line || null;
}

function validateOrder(order: {
  storyOrder: number | null;
  revealOrder: number | null;
  manuscriptOrder: number | null;
}): void {
  for (const [label, value] of [
    ["Story order", order.storyOrder],
    ["Reveal order", order.revealOrder],
    ["Manuscript order", order.manuscriptOrder],
  ] as const) {
    if (value !== null && value > 1_000_000) {
      throw new IpcError("validation_error", `${label} must be 1000000 or lower.`);
    }
  }
}

class MockBackend {
  private state: MockState;
  private readonly assistant: MockLocalAssistant;

  constructor() {
    this.state = loadState();
    this.assistant = new MockLocalAssistant({
      settings: () => this.state.localAssistantSettings,
      saveSettings: (settings) => {
        this.state.localAssistantSettings = settings;
        this.save();
      },
      currentProject: () => this.currentProject,
      save: () => this.save(),
      buildContextPackage: (input) => this.buildContextPackage(input),
    });
  }

  private advisoryFreshness(project: MockProject): MockAdvisoryFreshness {
    return {
      documentActive: (documentId) => project.documents.some((entry) => entry.id === documentId),
      currentRevisionId: (documentId) =>
        project.revisions[documentId]?.find((revision) => revision.isCurrent)?.id ?? null,
      blockText: (_documentId, revisionId, blockIndex) => {
        const content = project.revisionContent[revisionId];
        if (!content) return null;
        const node = (parseEditorDocument(content).content ?? [])[blockIndex];
        if (!node) return null;
        const text = nodeText(node).trim();
        return text || null;
      },
      recordActive: (kind, recordId) => {
        const pool = (
          {
            entity: project.entities,
            relationship: project.relationships,
            scene: project.scenes,
            event: project.events,
            character_profile: project.characterProfiles,
            character_state: project.characterStates,
            character_knowledge: project.characterKnowledge,
            reader_reveal: project.readerReveals,
            continuity_finding: project.continuityFindings,
            meaning_record: project.meaningRecords,
            editorial_signal: project.editorialSignals,
          } as unknown as Record<string, Array<Record<string, unknown>> | undefined>
        )[kind === "fact" ? "entity" : kind];
        if (kind === "fact") {
          const owner = project.entities.find((entity) =>
            entity.facts?.some((fact) => fact.id === recordId),
          );
          if (!owner) return false;
          const fact = owner.facts?.find((entry) => entry.id === recordId);
          return Boolean(fact) && !["rejected", "superseded"].includes(fact!.reviewStatus);
        }
        if (!pool) return false;
        const found = pool.find((item) => item.id === recordId);
        if (!found) return false;
        if (found.archivedAt) return false;
        if (found.status === "archived" || found.status === "dismissed") return false;
        if (kind === "editorial_signal") return found.status === "open";
        if (kind === "continuity_finding") {
          return found.status === "possible" || found.status === "likely";
        }
        if (found.reviewStatus === "rejected" || found.reviewStatus === "superseded") return false;
        return true;
      },
    };
  }

  private buildContextPackage(input: ContextPackageInput): ContextPackage {
    const project = this.currentProject;
    const structure = mockNarrativeStructure(project);
    const storyMap = this.storyMap(project);
    const canon = getMockCanonReviewSummary(project, (entry) => this.mockEvidence(project, entry));
    const evidence = (entry: MockFactEvidence) => this.mockEvidence(project, entry);
    const entityDetails = storyMap.entities.map((summary) => {
      const entity = project.entities.find((entry) => entry.id === summary.id);
      if (!entity) {
        throw new IpcError("validation_error", "That entity no longer exists in this project.");
      }
      return this.mockEntityDetail(project, entity);
    });
    const characterProfiles = [];
    const characterStates = [];
    const characterKnowledge = [];
    for (const summary of storyMap.entities) {
      if (summary.kind !== "character") continue;
      const profile = getMockCharacterProfile(project, summary.id, evidence);
      if (profile) characterProfiles.push(profile);
      characterStates.push(...listMockCharacterStates(project, summary.id, evidence));
      characterKnowledge.push(...listMockCharacterKnowledge(project, summary.id, evidence));
    }
    const openContinuity = listMockContinuity(project, {
      status: "open",
      limit: 100,
      offset: 0,
    } as ListContinuityFindingsInput);
    const allContinuity = listMockContinuity(project, {
      limit: 1,
    } as ListContinuityFindingsInput);
    const signals = this.invoke("list_editorial_signals", {
      input: {},
    }) as EditorialSignalList;
    return buildMockContextPackage(
      {
        projectId: project.id,
        documents: project.documents,
        archivedDocuments: project.archived.map((entry) => ({ id: entry.document.id })),
        books: project.books,
        revisions: project.revisions,
        revisionContent: project.revisionContent,
        draftDocumentIds: Object.keys(project.drafts),
        styleProfile: project.styleProfile,
        brief: buildMockEditorialBrief(project, canon.counts),
        frames: structure.frames,
        timelines: structure.timelines,
        defaultFrameId: structure.defaultFrameId,
        entityDetails,
        relationships: storyMap.relationships,
        scenes: storyMap.scenes,
        events: storyMap.events,
        characterProfiles,
        characterStates,
        characterKnowledge,
        readerReveals: listMockReaderReveals(project),
        meaningRecords: listMockMeaningRecords(project, evidence),
        continuityOpen: openContinuity.items,
        continuityResolvedCount: allContinuity.counts.confirmed + allContinuity.counts.dismissed,
        signals: signals.items,
      },
      input,
    );
  }

  private save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // The mock is a development aid; persistence is best-effort.
    }
  }

  private get currentProject(): MockProject {
    const project = this.state.projects.find((entry) => entry.id === this.state.currentId);
    if (!project) {
      throw new IpcError("no_project_open", "No project is currently open.");
    }
    return project;
  }

  private projectSummary(project: MockProject): ProjectSummary {
    return {
      id: project.id,
      name: project.name,
      path: project.path,
      schemaVersion: project.schemaVersion,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
      bookCount: project.books.length,
      documentCount: project.documents.length,
      wordCount: project.documents.reduce((total, document) => total + document.wordCount, 0),
    };
  }

  private revisionBackedProject(project: MockProject): MockProject {
    return project;
  }

  private entitySummary(entity: MockEntity): EntitySummary {
    return {
      id: entity.id,
      kind: entity.kind,
      name: entity.name,
      description: entity.description,
      status: entity.status,
      aliasCount: entity.aliases.length,
      factCount: entity.facts.length,
      createdAt: entity.createdAt,
      updatedAt: entity.updatedAt,
    };
  }

  private aliasOwners(project: MockProject, name: string, entityId: string): EntitySummary[] {
    const normalized = normalizedNarrativeName(name);
    return project.entities
      .filter(
        (entity) =>
          entity.id !== entityId &&
          entity.status === "active" &&
          entity.aliases.some((alias) => normalizedNarrativeName(alias.name) === normalized),
      )
      .map((entity) => this.entitySummary(entity));
  }

  private mockEvidence(project: MockProject, evidence: MockFactEvidence): EntityEvidence {
    const document = project.documents.find((entry) => entry.id === evidence.documentId);
    if (!document) {
      throw new IpcError("validation_error", "That evidence document no longer exists.");
    }
    const revisions = project.revisions[document.id] ?? [];
    const revision = revisions.find((entry) => entry.id === evidence.revisionId);
    if (!revision) {
      throw new IpcError("validation_error", "That evidence revision no longer exists.");
    }
    const current = revisions[0];
    const isCurrentRevision = current?.id === revision.id;
    const content = project.revisionContent[revision.id] ?? EMPTY_DOCUMENT_JSON;
    const block = blockTextAt(content, evidence.blockIndex);
    let status: EntityEvidence["status"] = "current";
    let staleReason: string | null = null;
    if (!isCurrentRevision) {
      status = "stale";
      staleReason = "The document has a newer revision.";
    } else if (!block) {
      status = "stale";
      staleReason = "The anchored block no longer exists.";
    } else {
      const chars = [...block];
      const start = evidence.charStart ?? 0;
      const end = evidence.charEnd ?? chars.length;
      const excerpt = chars.slice(start, end).join("");
      if (excerpt !== evidence.excerpt || hashContent(excerpt) !== evidence.excerptHash) {
        status = "stale";
        staleReason = "The source text changed.";
      }
    }
    return {
      id: evidence.id,
      documentId: evidence.documentId,
      documentTitle: document.title,
      revisionId: evidence.revisionId,
      revisionNumber: revision.revisionNumber,
      blockIndex: evidence.blockIndex,
      blockId: `block-${evidence.blockIndex}`,
      excerpt: evidence.excerpt,
      charStart: evidence.charStart,
      charEnd: evidence.charEnd,
      status,
      staleReason,
      isCurrentRevision,
      createdAt: evidence.createdAt,
    };
  }

  private mockFact(project: MockProject, fact: MockFact): EntityFact {
    const objectEntity = fact.objectEntityId
      ? project.entities.find((entity) => entity.id === fact.objectEntityId)
      : null;
    return {
      id: fact.id,
      subjectEntityId: fact.subjectEntityId,
      predicate: fact.predicate,
      objectEntityId: fact.objectEntityId,
      objectEntityName: objectEntity?.name ?? null,
      objectValue: fact.objectValue,
      valueType: fact.valueType,
      frame: fact.frame,
      timeline: fact.timeline,
      validFrom: fact.validFrom,
      validTo: fact.validTo,
      temporalNote: fact.temporalNote,
      origin: fact.origin,
      reviewStatus: fact.reviewStatus,
      reviewNote: fact.reviewNote,
      confidence: fact.confidence,
      createdAt: fact.createdAt,
      updatedAt: fact.updatedAt,
      reviewedAt: fact.reviewedAt,
      evidence: fact.evidence.map((evidence) => this.mockEvidence(project, evidence)),
    };
  }

  private relationshipRef(project: MockProject, entityId: string): EntityRelationship["source"] {
    const entity = project.entities.find((entry) => entry.id === entityId);
    if (!entity) {
      throw new IpcError("validation_error", "That entity no longer exists in this project.");
    }
    return { id: entity.id, name: entity.name, kind: entity.kind };
  }

  private mockRelationship(
    project: MockProject,
    relationship: MockRelationship,
  ): EntityRelationship {
    return {
      id: relationship.id,
      source: this.relationshipRef(project, relationship.sourceEntityId),
      target: this.relationshipRef(project, relationship.targetEntityId),
      relationKind: relationship.relationKind,
      label: relationship.label,
      inverseLabel: relationship.inverseLabel,
      direction: relationship.direction,
      frame: relationship.frame,
      timeline: relationship.timeline,
      validFrom: relationship.validFrom,
      validTo: relationship.validTo,
      confidence: relationship.confidence,
      origin: relationship.origin,
      reviewStatus: relationship.reviewStatus,
      reviewNote: relationship.reviewNote,
      createdAt: relationship.createdAt,
      updatedAt: relationship.updatedAt,
      reviewedAt: relationship.reviewedAt,
      archivedAt: relationship.archivedAt,
      evidence: relationship.evidence.map((evidence) => this.mockEvidence(project, evidence)),
    };
  }

  private entityRelationships(project: MockProject, entityId: string): EntityRelationships {
    const result: EntityRelationships = { outgoing: [], incoming: [], symmetric: [] };
    for (const relationship of project.relationships) {
      if (
        relationship.archivedAt ||
        (relationship.sourceEntityId !== entityId && relationship.targetEntityId !== entityId)
      ) {
        continue;
      }
      const item = this.mockRelationship(project, relationship);
      if (relationship.direction === "symmetric") {
        result.symmetric.push(item);
      } else if (relationship.sourceEntityId === entityId) {
        result.outgoing.push(item);
      } else {
        result.incoming.push(item);
      }
    }
    return result;
  }

  private entityRef(project: MockProject, entityId: string | null): EntityReference | null {
    if (!entityId) return null;
    const entity = project.entities.find((entry) => entry.id === entityId);
    if (!entity) return null;
    return { id: entity.id, name: entity.name, kind: entity.kind };
  }

  private mockSceneAnchor(
    project: MockProject,
    scene: MockScene,
  ): Pick<Scene, "anchorStatus" | "staleReason" | "isCurrentRevision"> {
    const document = project.documents.find((entry) => entry.id === scene.documentId);
    const revisions = document ? (project.revisions[document.id] ?? []) : [];
    const revision = revisions.find((entry) => entry.id === scene.revisionId);
    if (!document) {
      return {
        anchorStatus: "stale",
        staleReason: "The source document is missing.",
        isCurrentRevision: false,
      };
    }
    if (!revision) {
      return {
        anchorStatus: "stale",
        staleReason: "The source revision is missing.",
        isCurrentRevision: false,
      };
    }
    const isCurrentRevision = revisions[0]?.id === revision.id;
    if (!isCurrentRevision) {
      return {
        anchorStatus: "stale",
        staleReason: "The document has a newer revision.",
        isCurrentRevision: false,
      };
    }
    const content = project.revisionContent[revision.id] ?? EMPTY_DOCUMENT_JSON;
    if (!blockTextAt(content, scene.startBlock) || !blockTextAt(content, scene.endBlock)) {
      return {
        anchorStatus: "stale",
        staleReason: "The anchored block range no longer exists.",
        isCurrentRevision,
      };
    }
    return { anchorStatus: "current", staleReason: null, isCurrentRevision };
  }

  private requireSceneSource(
    project: MockProject,
    documentId: string,
    revisionId: string,
    startBlock: number,
    endBlock: number,
  ): { document: DocumentSummary; revision: RevisionSummary } {
    if (startBlock < 0 || endBlock < startBlock) {
      throw new IpcError(
        "validation_error",
        "The end block must be the same as or after the start block.",
      );
    }
    const document = project.documents.find((entry) => entry.id === documentId);
    if (!document) {
      throw new IpcError("validation_error", "Choose an active document from this project.");
    }
    const revision = (project.revisions[document.id] ?? []).find(
      (entry) => entry.id === revisionId,
    );
    if (!revision) {
      throw new IpcError("validation_error", "Choose a committed revision from this project.");
    }
    const content = project.revisionContent[revision.id] ?? EMPTY_DOCUMENT_JSON;
    if (!blockTextAt(content, startBlock) || !blockTextAt(content, endBlock)) {
      throw new IpcError(
        "validation_error",
        "The selected block range no longer exists in this revision.",
      );
    }
    return { document, revision };
  }

  private validateNarrativeContext(
    project: MockProject,
    frameId: string,
    timelineId: string | null,
    locationEntityId: string | null,
  ): void {
    activeMockFrame(project, frameId);
    if (timelineId) activeMockTimeline(project, timelineId);
    if (locationEntityId) {
      const location = project.entities.find(
        (entity) => entity.id === locationEntityId && entity.status === "active",
      );
      if (!location || location.kind !== "location") {
        throw new IpcError(
          "validation_error",
          "Choose an active location entity from this project.",
        );
      }
    }
  }

  private storyMap(project: MockProject): StoryMap {
    const structure = mockNarrativeStructure(project);
    const entities = project.entities
      .filter((entity) => entity.status === "active")
      .sort((left, right) => left.name.localeCompare(right.name) || left.id.localeCompare(right.id))
      .map((entity) => this.entitySummary(entity));
    const activeIds = new Set(entities.map((entity) => entity.id));
    const relationships = project.relationships
      .filter(
        (relationship) =>
          !relationship.archivedAt &&
          activeIds.has(relationship.sourceEntityId) &&
          activeIds.has(relationship.targetEntityId),
      )
      .sort(
        (left, right) =>
          left.relationKind.localeCompare(right.relationKind) ||
          left.label.localeCompare(right.label) ||
          left.id.localeCompare(right.id),
      )
      .map((relationship) => this.mockRelationship(project, relationship));
    const scenes = project.scenes
      .filter((scene) => !scene.archivedAt)
      .sort((left, right) => {
        const leftDocument = project.documents.find((entry) => entry.id === left.documentId);
        const rightDocument = project.documents.find((entry) => entry.id === right.documentId);
        return (
          (leftDocument?.title ?? "").localeCompare(rightDocument?.title ?? "") ||
          (left.manuscriptOrder ?? Number.MAX_SAFE_INTEGER) -
            (right.manuscriptOrder ?? Number.MAX_SAFE_INTEGER) ||
          left.createdAt.localeCompare(right.createdAt) ||
          left.id.localeCompare(right.id)
        );
      })
      .map((scene) => this.mockScene(project, scene));
    const events = project.events
      .filter((event) => !event.archivedAt)
      .sort(
        (left, right) =>
          (left.manuscriptOrder ?? Number.MAX_SAFE_INTEGER) -
            (right.manuscriptOrder ?? Number.MAX_SAFE_INTEGER) ||
          left.createdAt.localeCompare(right.createdAt) ||
          left.id.localeCompare(right.id),
      )
      .map((event) => this.mockEvent(project, event));
    return { ...structure, entities, relationships, scenes, events };
  }

  private mockScene(project: MockProject, scene: MockScene): Scene {
    const document = project.documents.find((entry) => entry.id === scene.documentId);
    const revision = (project.revisions[scene.documentId] ?? []).find(
      (entry) => entry.id === scene.revisionId,
    );
    if (!document || !revision) {
      throw new IpcError("validation_error", "That scene source no longer exists.");
    }
    const events = project.events
      .filter((event) => !event.archivedAt && event.sceneIds.includes(scene.id))
      .map((event) => ({ id: event.id, title: event.title }));
    return {
      id: scene.id,
      documentId: scene.documentId,
      documentTitle: document.title,
      revisionId: scene.revisionId,
      revisionNumber: revision.revisionNumber,
      startBlock: scene.startBlock,
      endBlock: scene.endBlock,
      title: scene.title,
      summary: scene.summary,
      frameId: scene.frameId,
      timelineId: scene.timelineId,
      location: this.entityRef(project, scene.locationEntityId),
      participants: scene.participantEntityIds
        .map((entityId) => this.entityRef(project, entityId))
        .filter((entity): entity is EntityReference => entity !== null && entity !== undefined),
      events,
      order: {
        storyOrder: scene.storyOrder,
        revealOrder: scene.revealOrder,
        manuscriptOrder: scene.manuscriptOrder,
      },
      reviewStatus: scene.reviewStatus,
      reviewNote: scene.reviewNote,
      ...this.mockSceneAnchor(project, scene),
      createdAt: scene.createdAt,
      updatedAt: scene.updatedAt,
      reviewedAt: scene.reviewedAt,
      archivedAt: scene.archivedAt,
    };
  }

  private mockWorldProfile(project: MockProject, profile: MockWorldProfile): WorldProfile {
    const entity = project.entities.find((entry) => entry.id === profile.entityId);
    if (!entity) {
      throw new IpcError("validation_error", "That entity no longer exists in this project.");
    }
    return {
      id: profile.id,
      entity: { id: entity.id, name: entity.name, kind: entity.kind },
      kind: profile.kind,
      parent: this.entityRef(project, profile.parentEntityId),
      seat: this.entityRef(project, profile.seatEntityId),
      summary: profile.summary,
      details: profile.details,
      foundedLabel: profile.foundedLabel,
      dissolvedLabel: profile.dissolvedLabel,
      reviewStatus: profile.reviewStatus,
      reviewNote: profile.reviewNote,
      createdAt: profile.createdAt,
      updatedAt: profile.updatedAt,
      reviewedAt: profile.reviewedAt,
      archivedAt: profile.archivedAt,
      evidence: profile.evidence.map((entry) => this.mockEvidence(project, entry)),
    };
  }

  private mockEvent(project: MockProject, event: MockEvent): NarrativeEvent {
    return {
      id: event.id,
      title: event.title,
      summary: event.summary,
      frameId: event.frameId,
      timelineId: event.timelineId,
      location: this.entityRef(project, event.locationEntityId),
      timeLabel: event.timeLabel,
      validFrom: event.validFrom,
      validTo: event.validTo,
      participants: event.participantEntityIds
        .map((entityId) => this.entityRef(project, entityId))
        .filter((entity): entity is EntityReference => entity !== null && entity !== undefined),
      scenes: event.sceneIds
        .map((sceneId) => project.scenes.find((scene) => scene.id === sceneId))
        .filter((scene): scene is MockScene => scene !== undefined && scene.archivedAt === null)
        .map((scene) => ({ id: scene.id, title: scene.title })),
      evidence: event.evidence.map((entry) => this.mockEvidence(project, entry)),
      order: {
        storyOrder: event.storyOrder,
        revealOrder: event.revealOrder,
        manuscriptOrder: event.manuscriptOrder,
      },
      reviewStatus: event.reviewStatus,
      reviewNote: event.reviewNote,
      createdAt: event.createdAt,
      updatedAt: event.updatedAt,
      reviewedAt: event.reviewedAt,
      archivedAt: event.archivedAt,
    };
  }

  private assertOrderAvailable(
    project: MockProject,
    table: "scenes" | "events",
    timelineId: string | null,
    axis: "storyOrder" | "revealOrder" | "manuscriptOrder",
    value: number | null,
    excludeId?: string,
  ): void {
    if (value === null) return;
    const entries = table === "scenes" ? project.scenes : project.events;
    const labels = {
      storyOrder: "Story order",
      revealOrder: "Reveal order",
      manuscriptOrder: "Manuscript order",
    } as const;
    const duplicate = entries.some(
      (entry) =>
        !entry.archivedAt &&
        entry.id !== excludeId &&
        (entry.timelineId ?? "") === (timelineId ?? "") &&
        entry[axis] === value,
    );
    if (duplicate) {
      throw new IpcError(
        "validation_error",
        `${labels[axis]} ${value} is already used in this timeline.`,
      );
    }
  }

  private mockEntityDetail(project: MockProject, entity: MockEntity): EntityDetail {
    const aliases: EntityAlias[] = entity.aliases
      .slice()
      .sort((left, right) =>
        left.isPrimary === right.isPrimary
          ? left.name.localeCompare(right.name)
          : left.isPrimary
            ? -1
            : 1,
      )
      .map((alias) => ({
        id: alias.id,
        entityId: alias.entityId,
        name: alias.name,
        isPrimary: alias.isPrimary,
        otherEntities: this.aliasOwners(project, alias.name, entity.id).map((other) => ({
          id: other.id,
          name: other.name,
          kind: other.kind,
        })),
        createdAt: alias.createdAt,
      }));
    return {
      entity: this.entitySummary(entity),
      aliases,
      facts: entity.facts.map((fact) => this.mockFact(project, fact)),
    };
  }

  invoke(command: string, args?: unknown): unknown {
    switch (command) {
      case "app_info":
        return {
          name: "Coauthor",
          version: "0.1.0-preview",
          schemaVersion: 1,
          platform: "web-preview",
        } satisfies AppInfo;
      case "default_project_parent":
        return DEFAULT_PARENT;
      case "list_recent_projects":
        return this.state.projects
          .filter((project) => project.listed && !project.projectArchived)
          .sort((left, right) => right.lastOpenedAt.localeCompare(left.lastOpenedAt))
          .map((project): RecentProject => ({
            id: project.id,
            name: project.name,
            path: project.path,
            lastOpenedAt: project.lastOpenedAt,
            available: true,
            archived: false,
          }));
      case "list_archived_projects":
        return this.state.projects
          .filter((project) => project.projectArchived)
          .map((project): RecentProject => ({
            id: project.id,
            name: project.name,
            path: project.path,
            lastOpenedAt: project.lastOpenedAt,
            available: true,
            archived: true,
          }));
      case "archive_project": {
        const { path } = args as { path: string };
        const project = this.state.projects.find((entry) => entry.path === path);
        if (!project)
          throw new IpcError("validation_error", "That project is not in the recent list.");
        project.projectArchived = true;
        project.listed = false;
        this.save();
        return null;
      }
      case "restore_project": {
        const { path } = args as { path: string };
        const project = this.state.projects.find((entry) => entry.path === path);
        if (!project)
          throw new IpcError("validation_error", "That archived project no longer exists.");
        project.projectArchived = false;
        project.listed = true;
        this.save();
        return null;
      }
      case "rename_project": {
        const { input } = args as { input: RenameProjectInput };
        const project = this.currentProject;
        const name = input.name.trim();
        if (!name)
          throw new IpcError("validation_error", "Enter a project name before continuing.");
        project.name = name;
        project.updatedAt = now();
        this.save();
        return this.projectSummary(project);
      }
      case "duplicate_project": {
        const { input } = args as { input: DuplicateProjectInput };
        const source = this.currentProject;
        const name = input.name.trim();
        if (!name)
          throw new IpcError("validation_error", "Enter a project name before continuing.");
        const path = `${input.parentDirectory}/${name}`;
        if (this.state.projects.some((entry) => entry.path === path)) {
          throw new IpcError(
            "validation_error",
            `A file or folder named '${name}' already exists in that location.`,
          );
        }
        const timestamp = now();
        const copy = structuredClone(source) as MockProject;
        copy.id = id();
        copy.name = name;
        copy.path = path;
        copy.listed = true;
        copy.projectArchived = false;
        copy.createdAt = timestamp;
        copy.updatedAt = timestamp;
        copy.lastOpenedAt = timestamp;
        this.state.projects.push(copy);
        this.save();
        return this.projectSummary(copy);
      }
      case "relocate_project": {
        const { input } = args as { input: RelocateProjectInput };
        const project = this.currentProject;
        const folder = project.path.split("/").pop() ?? project.name;
        const nextPath = `${input.parentDirectory}/${folder}`;
        if (
          this.state.projects.some((entry) => entry.id !== project.id && entry.path === nextPath)
        ) {
          throw new IpcError(
            "validation_error",
            `A file or folder named '${folder}' already exists in that location.`,
          );
        }
        project.path = nextPath;
        project.updatedAt = now();
        this.save();
        return this.projectSummary(project);
      }
      case "remove_recent_project": {
        const { path } = args as { path: string };
        const project = this.state.projects.find((entry) => entry.path === path);
        if (project) project.listed = false;
        this.save();
        return null;
      }
      case "create_project": {
        const input = args as { input: CreateProjectInput };
        const name = input.input.name.trim();
        if (!name) {
          throw new IpcError("validation_error", "Enter a project name before continuing.");
        }
        const path = `${input.input.parentDirectory}/${name}`;
        if (this.state.projects.some((project) => project.path === path)) {
          throw new IpcError(
            "validation_error",
            `A file or folder named '${name}' already exists in that location.`,
          );
        }
        const timestamp = now();
        const project: MockProject = {
          id: id(),
          name,
          path,
          schemaVersion: 1,
          databaseSchemaVersion: 28,
          createdAt: timestamp,
          updatedAt: timestamp,
          lastOpenedAt: timestamp,
          listed: true,
          projectArchived: false,
          books: [],
          documents: [],
          archived: [],
          revisions: {},
          revisionContent: {},
          snapshots: {},
          drafts: {},
          entities: [],
          relationships: [],
          narrativeFrames: [],
          narrativeTimelines: [],
          scenes: [],
          events: [],
          worldProfiles: [],
          characterProfiles: [],
          characterStates: [],
          characterKnowledge: [],
          worldTransitions: [],
          worldRules: [],
          socialResponses: [],
          meaningRecords: [],
          researchSources: [],
          researchNotes: [],
          publicationSettings: null,
          visualAssets: [],
          visualAssetContents: {},
          visualBoards: [],
          locationMapPlacements: [],
          readerReveals: [],
          styleProfile: null,
          mentions: [],
          sceneProposals: [],
          eventProposals: [],
          dialogueAttributions: [],
          continuityFindings: [],
          editorialSignals: [],
          localAssistantPermission: null,
          intelligenceRuns: [],
          intelligenceSuggestions: [],
          advisoryNotes: [],
        };
        ensureMockNarrativeDefaults(project);
        this.state.projects.push(project);
        this.state.currentId = project.id;
        this.save();
        return this.projectSummary(project);
      }
      case "open_project": {
        const { path } = args as { path: string };
        const project = this.state.projects.find((entry) => entry.path === path);
        if (!project) {
          throw new IpcError("project_not_found", `No project exists at ${path}.`);
        }
        project.listed = true;
        project.lastOpenedAt = now();
        this.state.currentId = project.id;
        this.save();
        return this.projectSummary(project);
      }
      case "close_project":
        this.state.currentId = null;
        this.save();
        return null;
      case "current_project": {
        const project = this.state.projects.find((entry) => entry.id === this.state.currentId);
        return project ? this.projectSummary(project) : null;
      }
      case "check_project_health": {
        const project = this.currentProject;
        const drafts = Object.values(project.drafts).length;
        return {
          status: drafts > 0 ? "warning" : "ok",
          checkedAt: now(),
          checks: [
            { id: "manifest", label: "Project manifest", status: "ok", detail: project.path },
            {
              id: "schema",
              label: "Project schema",
              status: "ok",
              detail: "version 1 (supported: 1)",
            },
            {
              id: "database-integrity",
              label: "Database integrity",
              status: "ok",
              detail: "ok",
            },
            {
              id: "recovery",
              label: "Unsaved recovery drafts",
              status: drafts > 0 ? "warning" : "ok",
              detail: `${drafts} recovery draft(s), 0 pending write marker(s)`,
            },
            {
              id: "asset-files",
              label: "Visual asset files",
              status: "ok",
              detail: "All referenced visual asset files are present",
            },
          ],
        } satisfies ProjectHealth;
      }
      case "get_workspace": {
        const project = this.revisionBackedProject(this.currentProject);
        return {
          project: this.projectSummary(project),
          books: [...project.books].sort((left, right) => left.position - right.position),
          documents: [...project.documents].sort((left, right) => left.position - right.position),
          archivedDocuments: [...project.archived].sort((left, right) =>
            right.archivedAt.localeCompare(left.archivedAt),
          ),
        } satisfies WorkspaceSnapshot;
      }
      case "create_book": {
        const input = args as { input: CreateBookInput };
        const project = this.currentProject;
        const title = input.input.title.trim();
        if (!title) throw new IpcError("validation_error", "Give this book a title.");
        const timestamp = now();
        const book: BookSummary = {
          id: id(),
          title,
          position: project.books.length,
          createdAt: timestamp,
          updatedAt: timestamp,
        };
        project.books.push(book);
        project.updatedAt = timestamp;
        this.save();
        return book;
      }
      case "create_document": {
        const input = args as { input: CreateDocumentInput };
        const project = this.currentProject;
        const title = input.input.title.trim();
        if (!title) throw new IpcError("validation_error", "Give this chapter a title.");
        if (!project.books.some((book) => book.id === input.input.bookId)) {
          throw new IpcError("validation_error", "That book no longer exists in this project.");
        }
        const timestamp = now();
        const position = project.documents.filter(
          (document) => document.bookId === input.input.bookId,
        ).length;
        const document: DocumentSummary = {
          id: id(),
          bookId: input.input.bookId,
          parentId: input.input.parentId ?? null,
          kind: input.input.kind,
          title,
          position,
          wordCount: 0,
          updatedAt: timestamp,
        };
        project.documents.push(document);
        project.revisions[document.id] = [];
        project.updatedAt = timestamp;
        this.save();
        return document;
      }
      case "rename_document": {
        const input = args as { input: RenameDocumentInput };
        const project = this.currentProject;
        const document = project.documents.find((entry) => entry.id === input.input.documentId);
        if (!document) {
          throw new IpcError("validation_error", "That document no longer exists.");
        }
        const title = input.input.title.trim();
        if (!title) throw new IpcError("validation_error", "Give this document a title.");
        document.title = title;
        document.updatedAt = now();
        this.save();
        return document;
      }
      case "archive_document": {
        const { documentId } = args as { documentId: string };
        const project = this.currentProject;
        const target = project.documents.find((entry) => entry.id === documentId);
        if (!target) {
          throw new IpcError("validation_error", "That document no longer exists.");
        }
        const ids = new Set<string>([documentId]);
        let changed = true;
        while (changed) {
          changed = false;
          for (const document of project.documents) {
            if (document.parentId && ids.has(document.parentId) && !ids.has(document.id)) {
              ids.add(document.id);
              changed = true;
            }
          }
        }
        const timestamp = now();
        for (const id of ids) {
          const document = project.documents.find((entry) => entry.id === id);
          if (!document) continue;
          const bookTitle =
            project.books.find((book) => book.id === document.bookId)?.title ?? "Manuscript";
          project.archived.push({ document, bookTitle, archivedAt: timestamp });
          project.documents = project.documents.filter((entry) => entry.id !== id);
        }
        project.updatedAt = timestamp;
        this.save();
        return null;
      }
      case "restore_document": {
        const { documentId } = args as { documentId: string };
        const project = this.currentProject;
        const entry = project.archived.find((item) => item.document.id === documentId);
        if (!entry) {
          throw new IpcError("validation_error", "That document is already active.");
        }
        project.archived = project.archived.filter((item) => item.document.id !== documentId);
        const document = {
          ...entry.document,
          position: project.documents.filter(
            (item) =>
              item.bookId === entry.document.bookId && item.parentId === entry.document.parentId,
          ).length,
          updatedAt: now(),
        };
        project.documents.push(document);
        project.updatedAt = now();
        this.save();
        return null;
      }
      case "reorder_document": {
        const { input } = args as { input: ReorderDocumentInput };
        const project = this.currentProject;
        const document = project.documents.find((entry) => entry.id === input.documentId);
        if (!document) {
          throw new IpcError("validation_error", "That document no longer exists.");
        }
        if (input.direction !== "up" && input.direction !== "down") {
          throw new IpcError("validation_error", "Reorder direction must be up or down.");
        }
        const siblings = project.documents
          .filter(
            (entry) => entry.bookId === document.bookId && entry.parentId === document.parentId,
          )
          .sort((left, right) => left.position - right.position);
        const index = siblings.findIndex((entry) => entry.id === document.id);
        const target = input.direction === "up" ? index - 1 : index + 1;
        if (index === -1 || target < 0 || target >= siblings.length) {
          throw new IpcError(
            "validation_error",
            input.direction === "up"
              ? "This document is already first."
              : "This document is already last.",
          );
        }
        [siblings[index], siblings[target]] = [siblings[target]!, siblings[index]!];
        siblings.forEach((entry, position) => {
          entry.position = position;
          entry.updatedAt = now();
        });
        this.save();
        return null;
      }
      case "search_project": {
        const { input } = args as { input: SearchInput };
        return searchMockProject(this.currentProject, input);
      }
      case "rebuild_search_index": {
        return rebuildMockSearchIndex(this.currentProject);
      }
      case "preview_import": {
        const { path } = args as { path: string };
        const extension = path.split(".").pop()?.toLocaleLowerCase() ?? "";
        if (!["txt", "text", "md", "markdown", "docx"].includes(extension)) {
          throw new IpcError(
            "validation_error",
            "Choose a .txt, .md, .markdown, or .docx manuscript file.",
          );
        }
        const title = importTitle(path);
        return {
          path,
          format: extension === "docx" ? "docx" : extension === "txt" ? "text" : "markdown",
          title,
          headings: [`${title} — scene one`],
          wordCount: 14,
          warnings: ["Browser preview imports a sample chapter instead of reading this file."],
        } satisfies ImportPreview;
      }
      case "import_manuscript": {
        const input = args as {
          input: { path: string; bookId: string | null; title: string | null };
        };
        const project = this.currentProject;
        let bookId = input.input.bookId;
        if (!bookId) {
          bookId = project.books[0]?.id ?? null;
          if (!bookId) {
            const book = this.invoke("create_book", {
              input: { title: "Book One" },
            }) as BookSummary;
            bookId = book.id;
          }
        }
        if (!project.books.some((book) => book.id === bookId)) {
          throw new IpcError("validation_error", "That book no longer exists in this project.");
        }
        const title = input.input.title?.trim() || importTitle(input.input.path);
        const document = this.invoke("create_document", {
          input: { bookId, parentId: null, kind: "chapter", title },
        }) as DocumentSummary;
        const contentJson = JSON.stringify({
          type: "doc",
          content: [
            { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: title }] },
            {
              type: "paragraph",
              content: [
                { type: "text", text: "The lighthouse keeper was waiting with two cups of tea." },
              ],
            },
          ],
        });
        const loaded = this.invoke("load_document", { documentId: document.id }) as {
          revisionId: string | null;
        };
        const revision = this.invoke("commit_revision", {
          input: {
            documentId: document.id,
            contentJson,
            baseRevisionId: loaded.revisionId,
            reason: "import",
          },
        }) as RevisionSummary;
        return {
          document,
          revision,
          sourceCopyPath: `imports/mock-${revision.id}/source.${input.input.path.split(".").pop() ?? "md"}`,
          format: input.input.path.toLocaleLowerCase().endsWith(".docx") ? "docx" : "markdown",
          wordCount: revision.wordCount,
          warnings: ["Browser preview imports a sample chapter instead of reading this file."],
        } satisfies ImportResult;
      }
      case "export_project": {
        const { input } = args as { input: { format: string } };
        if (!["markdown", "text", "docx", "pdf", "epub"].includes(input.format)) {
          throw new IpcError(
            "validation_error",
            "Export format must be markdown, text, docx, pdf, or epub.",
          );
        }
        const project = this.currentProject;
        const committed = project.documents.filter(
          (document) => (project.revisions[document.id] ?? []).length > 0,
        );
        if (committed.length === 0) {
          throw new IpcError(
            "validation_error",
            "This project has no committed chapters to export.",
          );
        }
        const slug =
          project.name
            .toLocaleLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/(^-|-$)/g, "") || "manuscript";
        const extension =
          input.format === "text" ? "txt" : input.format === "markdown" ? "md" : input.format;
        const warnings =
          input.format === "text"
            ? ["Plain text does not preserve emphasis."]
            : input.format === "docx"
              ? ["DOCX export keeps unsupported marks as plain text."]
              : input.format === "pdf" || input.format === "epub"
                ? publicationWarningsForProject(project, input.format === "pdf")
                : [];
        return {
          path: `exports/${slug}-${Date.now()}.${extension}`,
          format: input.format,
          documentCount: committed.length,
          wordCount: committed.reduce((total, document) => total + document.wordCount, 0),
          warnings,
        } satisfies ExportResult;
      }
      case "get_publication_settings": {
        const project = this.currentProject;
        return project.publicationSettings ?? defaultMockPublicationSettings(project.name);
      }
      case "save_publication_settings": {
        const { input } = args as { input: SavePublicationSettingsInput };
        const project = this.currentProject;
        const saved = saveMockPublicationSettings(input, now());
        project.publicationSettings = saved;
        this.save();
        return saved;
      }
      case "get_publication_preflight": {
        const project = this.currentProject;
        const settings =
          project.publicationSettings ?? defaultMockPublicationSettings(project.name);
        return mockPublicationPreflight(project, settings);
      }
      case "export_project_archive": {
        const project = this.currentProject;
        return {
          path: `exports/${project.name.toLocaleLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now()}.coauthorarchive`,
          entryCount: 3 + project.documents.length + project.visualAssets.length,
          totalBytes: 8192 + project.documents.length * 2048,
        } satisfies ProjectArchiveExportResult;
      }
      case "inspect_project_archive": {
        const { path } = args as { path: string };
        if (!path.trim()) {
          throw new IpcError("validation_error", "Choose a project archive to import.");
        }
        const name = importTitle(path.trim());
        const existing = this.state.projects.find(
          (project) => project.name.toLocaleLowerCase() === name.toLocaleLowerCase(),
        );
        return {
          format: "coauthor-archive",
          archiveVersion: 1,
          projectId: existing?.id ?? id(),
          name,
          schemaVersion: 1,
          databaseSchemaVersion: existing?.databaseSchemaVersion ?? 28,
          compatible: true,
          documentCount: existing?.documents.length ?? 0,
          entityCount: existing?.entities.length ?? 0,
          assetCount: existing?.visualAssets.length ?? 0,
          entryCount: existing ? 3 + existing.documents.length : 3,
          totalBytes: 8192,
          missingAssets: [],
          missingRequiredFiles: [],
          warnings: ["Browser preview restores a sample archive without reading local files."],
        } satisfies ProjectArchivePreview;
      }
      case "import_project_archive": {
        const { input } = args as { input: ImportProjectArchiveInput };
        if (this.state.currentId) {
          throw new IpcError(
            "project_already_open",
            "Close the open project before importing an archive.",
          );
        }
        const name = importTitle(input.archivePath.trim());
        const path = `${input.destinationParent.trim()}/${name}`;
        if (this.state.projects.some((project) => project.path === path)) {
          throw new IpcError(
            "validation_error",
            `A file or folder named '${name}' already exists in that location.`,
          );
        }
        const timestamp = now();
        const project: MockProject = {
          id: id(),
          name,
          path,
          schemaVersion: 1,
          databaseSchemaVersion: 28,
          createdAt: timestamp,
          updatedAt: timestamp,
          lastOpenedAt: timestamp,
          listed: true,
          projectArchived: false,
          books: [],
          documents: [],
          archived: [],
          revisions: {},
          revisionContent: {},
          snapshots: {},
          drafts: {},
          entities: [],
          relationships: [],
          narrativeFrames: [],
          narrativeTimelines: [],
          scenes: [],
          events: [],
          worldProfiles: [],
          characterProfiles: [],
          characterStates: [],
          characterKnowledge: [],
          worldTransitions: [],
          worldRules: [],
          socialResponses: [],
          meaningRecords: [],
          researchSources: [],
          researchNotes: [],
          publicationSettings: null,
          visualAssets: [],
          visualAssetContents: {},
          visualBoards: [],
          locationMapPlacements: [],
          readerReveals: [],
          styleProfile: null,
          mentions: [],
          sceneProposals: [],
          eventProposals: [],
          dialogueAttributions: [],
          continuityFindings: [],
          editorialSignals: [],
          localAssistantPermission: null,
          intelligenceRuns: [],
          intelligenceSuggestions: [],
          advisoryNotes: [],
        };
        ensureMockNarrativeDefaults(project);
        this.state.projects.push(project);
        this.state.currentId = project.id;
        this.save();
        return {
          project: this.projectSummary(project),
          warnings: ["Browser preview restores a sample archive without reading local files."],
          missingAssets: [],
        } satisfies ProjectArchiveImportResult;
      }
      case "get_editorial_brief": {
        const project = this.currentProject;
        const canon = getMockCanonReviewSummary(project, (entry) =>
          this.mockEvidence(project, entry),
        );
        return buildMockEditorialBrief(project, canon.counts) satisfies EditorialBrief;
      }
      case "get_context_package": {
        const { input } = args as { input: ContextPackageInput };
        return this.buildContextPackage(input);
      }
      case "scan_editorial_signals": {
        const project = this.currentProject;
        const nowIso = now();
        const previous = new Map(
          project.editorialSignals.map((signal) => [
            `${signal.documentId}|${signal.revisionId}|${signal.blockId}|${signal.rule}|${signal.charStart}|${signal.charEnd}`,
            signal,
          ]),
        );
        const next: MockEditorialSignal[] = [];
        const add = (
          documentId: string,
          revisionId: string,
          blockId: string,
          blockIndex: number,
          charStart: number,
          charEnd: number,
          rule: EditorialSignalRule,
          detail: string,
          excerpt: string,
        ) => {
          const key = `${documentId}|${revisionId}|${blockId}|${rule}|${charStart}|${charEnd}`;
          const existing = previous.get(key);
          next.push({
            id: existing?.id ?? id(),
            documentId,
            revisionId,
            blockId,
            blockIndex,
            charStart,
            charEnd,
            rule,
            detail,
            excerpt,
            status: existing && existing.status !== "open" ? existing.status : "open",
            createdAt: existing?.createdAt ?? nowIso,
            updatedAt: nowIso,
            reviewedAt: existing?.reviewedAt ?? null,
          });
        };
        let skippedDocuments = 0;
        for (const document of project.documents) {
          const current = (project.revisions[document.id] ?? [])[0];
          if (!current) continue;
          const content = project.revisionContent[current.id];
          if (!content) {
            skippedDocuments += 1;
            continue;
          }
          const blocks: { index: number; text: string }[] = [];
          for (let index = 0; ; index += 1) {
            const text = rawBlockTextAt(content, index);
            if (text === null) break;
            if (text.trim()) blocks.push({ index, text: text.trim() });
          }
          let totalWords = 0;
          let totalSentences = 0;
          let totalChars = 0;
          let dialogueChars = 0;
          for (const block of blocks) {
            const words = block.text.split(/\s+/).filter(Boolean);
            totalWords += words.length;
            totalChars += [...block.text].length;
            if (/["“”]/.test(block.text)) dialogueChars += [...block.text].length;
            if (words.length > 180) {
              add(
                document.id,
                current.id,
                `block-${block.index}`,
                block.index,
                0,
                [...block.text].length,
                "long_paragraph",
                `This paragraph has ${words.length} words. The fixed threshold is 180.`,
                block.text.slice(0, 240),
              );
            }
            const sentences = block.text.match(/[^.!?]+[.!?]+["'”’]?|[^.!?]+$/g) ?? [block.text];
            let cursor = 0;
            let lastOpening: string | null = null;
            let run = 0;
            let runStart = 0;
            for (const raw of sentences) {
              const lead = raw.length - raw.trimStart().length;
              const start = cursor + lead;
              const sentence = raw.trim();
              cursor += raw.length;
              if (!sentence) continue;
              totalSentences += 1;
              const startWords = sentence.split(/\s+/);
              if (startWords.length > 45) {
                add(
                  document.id,
                  current.id,
                  `block-${block.index}`,
                  block.index,
                  start,
                  start + sentence.length,
                  "long_sentence",
                  `This sentence has ${startWords.length} words. The fixed threshold is 45.`,
                  sentence.slice(0, 240),
                );
              }
              const opening = (
                startWords[0]?.replace(/[^\p{L}\p{N}]/gu, "") ?? ""
              ).toLocaleLowerCase();
              if (opening && opening === lastOpening) {
                run += 1;
                if (run === 3) {
                  add(
                    document.id,
                    current.id,
                    `block-${block.index}`,
                    block.index,
                    runStart,
                    start + sentence.length,
                    "repeated_opening",
                    `Three sentences in a row start with “${opening}”.`,
                    block.text.slice(runStart, start + 240),
                  );
                }
              } else {
                lastOpening = opening || null;
                run = 1;
                runStart = start;
              }
            }
            for (const phrase of [
              "very ",
              "really ",
              "just ",
              "began to ",
              "seemed to ",
              "in order to ",
              "could see that ",
            ]) {
              const at = block.text.toLocaleLowerCase().indexOf(phrase);
              if (at >= 0) {
                add(
                  document.id,
                  current.id,
                  `block-${block.index}`,
                  block.index,
                  at,
                  at + phrase.length,
                  "filler_phrase",
                  `Possible filler phrase “${phrase.trim()}”. Keep it only if it is intentional.`,
                  block.text.slice(at, at + phrase.length),
                );
              }
            }
            for (const phrase of MOCK_CLICHE_PHRASES) {
              const match = findMockPhraseMatch(block.text, phrase);
              if (match) {
                add(
                  document.id,
                  current.id,
                  `block-${block.index}`,
                  block.index,
                  match.start,
                  match.end,
                  "cliche_phrase",
                  `Possible cliché phrase “${phrase}”. Keep it if it serves the voice; this is an observation, not a defect.`,
                  block.text.slice(match.start, match.end),
                );
              }
            }
          }
          for (const repeated of mockRepeatedPhrases(blocks)) {
            add(
              document.id,
              current.id,
              `block-${repeated.firstBlockIndex}`,
              repeated.firstBlockIndex,
              repeated.firstStart,
              repeated.firstEnd,
              "repeated_phrase",
              `The phrase “${repeated.phrase}” appears in ${repeated.paragraphs.size} paragraphs. Check whether the repetition is intentional.`,
              repeated.firstExcerpt,
            );
          }
          if (totalSentences > 0) {
            add(
              document.id,
              current.id,
              "summary",
              0,
              0,
              0,
              "chapter_metrics",
              `${totalWords} words, ${totalSentences} sentences, average sentence length ${(totalWords / totalSentences).toFixed(1)} words, dialogue share ${totalChars ? Math.round((dialogueChars * 100) / totalChars) : 0}%.`,
              "Chapter reading metrics",
            );
          }
        }
        for (const signal of previous.values()) {
          if (signal.status !== "open" && !next.some((entry) => entry.id === signal.id)) {
            next.push(signal);
          }
        }
        project.editorialSignals = next;
        this.save();
        const open = next.filter((signal) => signal.status === "open").length;
        return {
          open,
          created: open,
          updated: 0,
          removed: 0,
          skippedDocuments,
        } satisfies ScanEditorialSignalsResult;
      }
      case "list_editorial_signals": {
        const { input } = args as { input: ListEditorialSignalsInput };
        const project = this.currentProject;
        const counts = { open: 0, intentional: 0, dismissed: 0 };
        const items: EditorialSignal[] = [];
        for (const signal of project.editorialSignals) {
          counts[signal.status] += 1;
          const document = project.documents.find((entry) => entry.id === signal.documentId);
          const current = (project.revisions[signal.documentId] ?? [])[0];
          const isCurrentRevision = current?.id === signal.revisionId;
          const staleReason = !document
            ? "The document is archived."
            : !isCurrentRevision
              ? "The document has a newer revision."
              : null;
          if (input.rule && input.rule !== signal.rule) continue;
          if (input.status && input.status !== signal.status) continue;
          if (input.documentId && input.documentId !== signal.documentId) continue;
          const revisionNumber =
            (project.revisions[signal.documentId] ?? []).find(
              (entry) => entry.id === signal.revisionId,
            )?.revisionNumber ?? 0;
          items.push({
            ...signal,
            documentTitle: document?.title ?? "Archived document",
            revisionNumber,
            isCurrentRevision,
            isStale: staleReason !== null,
            staleReason,
          });
        }
        return { items, total: items.length, counts } satisfies EditorialSignalList;
      }
      case "resolve_editorial_signal": {
        const { input } = args as { input: ResolveEditorialSignalInput };
        const project = this.currentProject;
        const signal = project.editorialSignals.find((entry) => entry.id === input.signalId);
        if (!signal)
          throw new IpcError("validation_error", "That editorial signal no longer exists.");
        if (signal.status !== "open")
          throw new IpcError("validation_error", "That editorial signal is already decided.");
        const current = (project.revisions[signal.documentId] ?? [])[0];
        if (!current || current.id !== signal.revisionId) {
          throw new IpcError(
            "validation_error",
            "That signal's source changed. Scan again before deciding.",
          );
        }
        signal.status = input.action;
        signal.reviewedAt = now();
        signal.updatedAt = signal.reviewedAt;
        this.save();
        const list = this.invoke("list_editorial_signals", { input: {} }) as EditorialSignalList;
        return list.items.find((entry) => entry.id === signal.id) as EditorialSignal;
      }
      case "search_records": {
        const { input } = args as { input: SearchRecordsInput };
        const query = input.query.trim().toLocaleLowerCase();
        const limit = Math.min(Math.max(input.limit ?? 30, 1), 50);
        if (!query) return { items: [], total: 0, limit } satisfies SearchRecordsResult;
        const project = this.currentProject;
        const hits: Array<{
          kind: RecordSearchKind;
          id: string;
          title: string;
          summary: string;
          field: string;
        }> = [];
        const add = (
          kind: RecordSearchKind,
          idValue: string,
          title: string,
          summary: string,
          field = "summary",
        ) => {
          if (
            title.toLocaleLowerCase().includes(query) ||
            summary.toLocaleLowerCase().includes(query)
          ) {
            hits.push({ kind, id: idValue, title, summary, field });
          }
        };
        for (const entity of project.entities) {
          if (entity.archivedAt) continue;
          add("entity", entity.id, entity.name, entity.description || entity.kind, "description");
        }
        for (const profile of project.worldProfiles) {
          if (profile.archivedAt) continue;
          const entity = project.entities.find((entry) => entry.id === profile.entityId);
          add("world_profile", profile.id, entity?.name ?? profile.kind, profile.summary);
        }
        for (const relationship of project.relationships) {
          if (relationship.archivedAt) continue;
          add(
            "relationship",
            relationship.id,
            relationship.label || relationship.relationKind,
            relationship.relationKind,
          );
        }
        for (const scene of project.scenes) {
          if (scene.archivedAt) continue;
          add("scene", scene.id, scene.title, scene.summary);
        }
        for (const event of project.events) {
          if (event.archivedAt) continue;
          add("event", event.id, event.title, event.summary);
        }
        for (const frame of project.narrativeFrames) {
          if (frame.archivedAt) continue;
          add("frame", frame.id, frame.label, frame.description);
        }
        for (const timeline of project.narrativeTimelines) {
          if (timeline.archivedAt) continue;
          add("timeline", timeline.id, timeline.label, timeline.description);
        }
        for (const profile of project.characterProfiles) {
          const entity = project.entities.find(
            (entry) => entry.id === (profile as unknown as { entityId?: string }).entityId,
          );
          add(
            "character_profile",
            profile.id,
            entity?.name ?? "Character profile",
            (profile as unknown as { summary?: string }).summary ?? "",
          );
        }
        for (const knowledge of project.characterKnowledge) {
          if ((knowledge as unknown as { archivedAt?: string | null }).archivedAt) continue;
          add(
            "character_knowledge",
            knowledge.id,
            (knowledge as unknown as { claim?: string }).claim ?? "",
            (knowledge as unknown as { reviewNote?: string }).reviewNote ?? "",
            "claim",
          );
        }
        for (const reveal of project.readerReveals) {
          if ((reveal as unknown as { archivedAt?: string | null }).archivedAt) continue;
          add(
            "reader_reveal",
            reveal.id,
            (reveal as unknown as { claim?: string }).claim ?? "",
            (reveal as unknown as { excerpt?: string }).excerpt ?? "",
            "excerpt",
          );
        }
        for (const transition of project.worldTransitions) {
          if ((transition as unknown as { archivedAt?: string | null }).archivedAt) continue;
          const prior = (transition as unknown as { priorState?: string }).priorState ?? "";
          const next = (transition as unknown as { newState?: string }).newState ?? "";
          add("world_transition", transition.id, prior, next, "newState");
        }
        for (const rule of project.worldRules) {
          if ((rule as unknown as { archivedAt?: string | null }).archivedAt) continue;
          add(
            "world_rule",
            rule.id,
            (rule as unknown as { title?: string }).title ?? "",
            (rule as unknown as { statement?: string }).statement ?? "",
          );
        }
        for (const record of project.meaningRecords) {
          if ((record as unknown as { archivedAt?: string | null }).archivedAt) continue;
          add(
            "meaning_record",
            record.id,
            (record as unknown as { title?: string }).title ?? "",
            (record as unknown as { statement?: string }).statement ?? "",
          );
        }
        for (const asset of project.visualAssets) {
          add(
            "visual_asset",
            asset.id,
            asset.title,
            asset.description ?? asset.altText ?? "",
            "description",
          );
        }
        for (const board of project.visualBoards) {
          add("visual_board", board.id, board.title, board.description ?? "", "description");
        }
        for (const placement of project.locationMapPlacements) {
          const entity = project.entities.find((entry) => entry.id === placement.entityId);
          add(
            "map_location",
            placement.entityId,
            entity?.name ?? "Map location",
            placement.regionLabel ?? "",
            "region",
          );
        }
        const kindOrder: Record<RecordSearchKind, number> = {
          entity: 0,
          scene: 1,
          event: 2,
          frame: 3,
          timeline: 4,
          world_profile: 5,
          fact: 6,
          relationship: 7,
          character_profile: 8,
          character_knowledge: 9,
          reader_reveal: 10,
          world_transition: 11,
          world_rule: 12,
          meaning_record: 13,
          visual_asset: 14,
          visual_board: 15,
          map_location: 16,
        };
        const surfaceOf = (kind: RecordSearchKind): string => {
          if (kind === "entity" || kind === "world_profile") return "entities";
          if (kind === "scene" || kind === "event") return "scenes_events";
          if (kind === "character_profile") return "characters";
          if (kind === "character_knowledge") return "knowledge";
          if (kind === "reader_reveal") return "reveals";
          if (kind === "world_transition") return "transitions";
          if (kind === "world_rule") return "rules";
          if (kind === "meaning_record") return "meaning";
          if (kind === "visual_asset" || kind === "visual_board") return "visuals";
          if (kind === "map_location") return "map";
          return "narrative";
        };
        const rank = (title: string) => {
          const lower = title.toLocaleLowerCase();
          return lower === query ? 0 : lower.startsWith(query) ? 1 : lower.includes(query) ? 2 : 3;
        };
        const items: RecordSearchResult[] = hits
          .map((hit) => ({
            id: hit.id,
            kind: hit.kind,
            kindLabel: hit.kind.replaceAll("_", " ").replace(/^./, (char) => char.toUpperCase()),
            title: hit.title,
            summary: hit.summary.slice(0, 200),
            surface: surfaceOf(hit.kind),
            matchedField: hit.field,
          }))
          .sort((left, right) => {
            const titleRank = (result: RecordSearchResult) => rank(result.title);
            const fieldRank = (result: RecordSearchResult) =>
              result.matchedField === "title" ? 0 : 1;
            return (
              titleRank(left) - titleRank(right) ||
              fieldRank(left) - fieldRank(right) ||
              kindOrder[left.kind] - kindOrder[right.kind] ||
              left.title.toLocaleLowerCase().localeCompare(right.title.toLocaleLowerCase()) ||
              left.id.localeCompare(right.id)
            );
          });
        return {
          items: items.slice(0, limit),
          total: items.length,
          limit,
        } satisfies SearchRecordsResult;
      }
      case "batch_resolve_review_items": {
        const { input } = args as { input: BatchResolveReviewItemsInput };
        const project = this.currentProject;
        const outcomes: BatchReviewOutcome[] = [];
        const action = input.action;
        const note = input.note?.trim() ?? "";
        const timestamp = now();
        const outcome = (
          kind: string,
          itemId: string,
          status: BatchReviewOutcomeStatus,
          reason: string | null = null,
        ) => {
          outcomes.push({ kind, id: itemId, status, reason });
        };
        for (const item of input.items) {
          const kind = item.kind;
          if (kind === "mention") {
            const mention = project.mentions.find((entry) => entry.id === item.id);
            if (!mention) {
              outcome(kind, item.id, "failed", "The item no longer exists in this project.");
              continue;
            }
            if (mention.status === "confirmed" || mention.status === "rejected") {
              outcome(kind, item.id, "skipped", "Already decided.");
              continue;
            }
            if (action === "confirm") {
              const candidates = mention.candidates.filter((candidate) => {
                const entity = project.entities.find((entry) => entry.id === candidate.entityId);
                return entity && entity.status === "active" && !entity.archivedAt;
              });
              if (mention.status === "ambiguous" || candidates.length !== 1) {
                outcome(kind, item.id, "skipped", "Needs a manual entity choice.");
                continue;
              }
              mention.status = "confirmed";
              mention.confirmedEntityId = candidates[0].entityId;
            } else {
              mention.status = "rejected";
              mention.confirmedEntityId = null;
            }
            mention.reviewNote = note;
            mention.reviewedAt = timestamp;
            outcome(kind, item.id, "updated");
          } else if (kind === "dialogue") {
            const dialogue = project.dialogueAttributions.find((entry) => entry.id === item.id);
            if (!dialogue) {
              outcome(kind, item.id, "failed", "The item no longer exists in this project.");
              continue;
            }
            if (dialogue.status === "confirmed" || dialogue.status === "rejected") {
              outcome(kind, item.id, "skipped", "Already decided.");
              continue;
            }
            if (action === "confirm") {
              const candidates = dialogue.candidates.filter(
                (candidate) => !candidate.entityArchived,
              );
              if (dialogue.status !== "candidate" || candidates.length !== 1) {
                outcome(kind, item.id, "skipped", "Needs a manual speaker choice.");
                continue;
              }
              dialogue.status = "confirmed";
              dialogue.speakerEntityId = candidates[0].entityId;
            } else {
              dialogue.status = "rejected";
              dialogue.speakerEntityId = null;
            }
            dialogue.reviewNote = note;
            dialogue.reviewedAt = timestamp;
            outcome(kind, item.id, "updated");
          } else {
            const proposals = kind === "scene" ? project.sceneProposals : project.eventProposals;
            const proposal = proposals.find((entry) => entry.id === item.id);
            if (!proposal) {
              outcome(kind, item.id, "failed", "The item no longer exists in this project.");
              continue;
            }
            if (proposal.status !== "unreviewed") {
              outcome(kind, item.id, "skipped", "Already decided.");
              continue;
            }
            proposal.status = action === "confirm" ? "confirmed" : "rejected";
            proposal.reviewNote = note;
            proposal.reviewedAt = timestamp;
            proposal.updatedAt = timestamp;
            outcome(kind, item.id, "updated");
          }
        }
        this.save();
        return {
          outcomes,
          updated: outcomes.filter((entry) => entry.status === "updated").length,
          skipped: outcomes.filter((entry) => entry.status === "skipped").length,
          failed: outcomes.filter((entry) => entry.status === "failed").length,
        } satisfies BatchReviewResult;
      }
      case "batch_resolve_continuity_findings": {
        const { input } = args as { input: BatchResolveContinuityFindingsInput };
        const project = this.currentProject;
        const outcomes: BatchReviewOutcome[] = [];
        const timestamp = now();
        const note = input.note?.trim() ?? "";
        for (const findingId of input.findingIds) {
          const finding = project.continuityFindings.find((entry) => entry.id === findingId);
          if (!finding) {
            outcomes.push({
              kind: "continuity",
              id: findingId,
              status: "failed",
              reason: "The finding no longer exists in this project.",
            });
          } else if (finding.status !== "possible" && finding.status !== "likely") {
            outcomes.push({
              kind: "continuity",
              id: findingId,
              status: "skipped",
              reason: "Already decided.",
            });
          } else {
            finding.status = input.action === "confirm" ? "confirmed" : "dismissed";
            finding.reviewNote = note;
            finding.reviewedAt = timestamp;
            finding.updatedAt = timestamp;
            outcomes.push({ kind: "continuity", id: findingId, status: "updated", reason: null });
          }
        }
        this.save();
        return {
          outcomes,
          updated: outcomes.filter((entry) => entry.status === "updated").length,
          skipped: outcomes.filter((entry) => entry.status === "skipped").length,
          failed: outcomes.filter((entry) => entry.status === "failed").length,
        } satisfies BatchReviewResult;
      }
      case "split_chapter": {
        const { input } = args as { input: SplitChapterInput };
        const project = this.currentProject;
        const document = project.documents.find((entry) => entry.id === input.documentId);
        if (!document) throw new IpcError("validation_error", "That chapter no longer exists.");
        if (document.kind !== "chapter")
          throw new IpcError("validation_error", "Only chapters can be split.");
        const current = (project.revisions[document.id] ?? [])[0];
        if (!current)
          throw new IpcError("validation_error", "This chapter has no committed text to split.");
        const contentJson = project.revisionContent[current.id] ?? EMPTY_DOCUMENT_JSON;
        const parsed = JSON.parse(contentJson) as { type?: string; content?: unknown[] };
        const nodes = parsed.content ?? [];
        if (input.blockIndex <= 0 || input.blockIndex >= nodes.length) {
          throw new IpcError(
            "validation_error",
            "Choose a block boundary between the start and end of the chapter.",
          );
        }
        const beforeJson = JSON.stringify({ ...parsed, content: nodes.slice(0, input.blockIndex) });
        const afterJson = JSON.stringify({ ...parsed, content: nodes.slice(input.blockIndex) });
        if (contentWordCount(beforeJson) === 0 || contentWordCount(afterJson) === 0) {
          throw new IpcError("validation_error", "Both sides of the split need text.");
        }
        const newTitle = input.newTitle.trim();
        if (!newTitle) throw new IpcError("validation_error", "Give the new chapter a title.");
        this.invoke("commit_revision", {
          input: {
            documentId: document.id,
            contentJson: beforeJson,
            baseRevisionId: current.id,
            reason: "manual",
          },
        }) as RevisionSummary;
        const timestamp = now();
        const newDocumentId = id();
        const position = document.position + 1;
        for (const entry of project.documents) {
          if (entry.id !== document.id && entry.position >= position) entry.position += 1;
        }
        const newDocument: DocumentSummary = {
          id: newDocumentId,
          bookId: document.bookId,
          parentId: document.parentId ?? null,
          kind: "chapter",
          title: newTitle,
          position,
          wordCount: 0,
          updatedAt: timestamp,
        };
        project.documents.push(newDocument);
        project.revisions[newDocumentId] = [];
        const newRevision = this.invoke("commit_revision", {
          input: {
            documentId: newDocumentId,
            contentJson: afterJson,
            baseRevisionId: null,
            reason: "manual",
          },
        }) as RevisionSummary;
        this.save();
        return {
          sourceDocument: project.documents.find(
            (entry) => entry.id === document.id,
          ) as DocumentSummary,
          newDocument: project.documents.find(
            (entry) => entry.id === newDocumentId,
          ) as DocumentSummary,
          newRevisionId: newRevision.id,
        } satisfies SplitChapterResult;
      }
      case "load_document": {
        const { documentId } = args as { documentId: string };
        const project = this.currentProject;
        const document = project.documents.find((entry) => entry.id === documentId);
        if (!document) {
          throw new IpcError("validation_error", "That document no longer exists.");
        }
        const revisions = project.revisions[documentId] ?? [];
        const current = revisions[0];
        let contentJson = EMPTY_DOCUMENT_JSON;
        let wordCount = 0;
        if (current) {
          contentJson = project.revisionContent[current.id] ?? EMPTY_DOCUMENT_JSON;
          wordCount = current.wordCount;
        }
        const draft = project.drafts[documentId];
        const recovered = Boolean(draft && !sameContent(draft.contentJson, contentJson));
        if (recovered && draft) {
          contentJson = draft.contentJson;
          wordCount = contentWordCount(draft.contentJson);
        }
        return {
          documentId: document.id,
          bookId: document.bookId,
          kind: document.kind,
          title: document.title,
          contentJson,
          revisionId: current?.id ?? null,
          revisionNumber: current?.revisionNumber ?? 0,
          wordCount,
          recovered,
          recoveredAt: recovered ? (draft?.savedAt ?? null) : null,
          updatedAt: document.updatedAt,
        } satisfies DocumentContent;
      }
      case "save_draft": {
        const input = args as { input: SaveDraftInput };
        const project = this.currentProject;
        const document = project.documents.find((entry) => entry.id === input.input.documentId);
        if (!document) throw new IpcError("validation_error", "That document no longer exists.");
        const revisions = project.revisions[document.id] ?? [];
        const current = revisions[0];
        const currentContent = current ? project.revisionContent[current.id] : undefined;
        if (currentContent && sameContent(currentContent, input.input.contentJson)) {
          delete project.drafts[document.id];
          this.save();
          return {
            savedAt: now(),
            wordCount: contentWordCount(input.input.contentJson),
            contentHash: hashContent(input.input.contentJson),
            pendingRecovery: false,
          } satisfies SaveDraftResult;
        }
        const savedAt = now();
        project.drafts[document.id] = {
          contentJson: input.input.contentJson,
          baseRevisionId: current?.id ?? input.input.baseRevisionId ?? null,
          savedAt,
        };
        this.save();
        return {
          savedAt,
          wordCount: contentWordCount(input.input.contentJson),
          contentHash: hashContent(input.input.contentJson),
          pendingRecovery: true,
        } satisfies SaveDraftResult;
      }
      case "discard_draft": {
        const { documentId } = args as { documentId: string };
        const project = this.currentProject;
        delete project.drafts[documentId];
        this.save();
        return null;
      }
      case "commit_revision": {
        const input = args as { input: CommitRevisionInput };
        const project = this.currentProject;
        const document = project.documents.find((entry) => entry.id === input.input.documentId);
        if (!document) throw new IpcError("validation_error", "That document no longer exists.");
        const revisions = project.revisions[document.id] ?? [];
        const current = revisions[0];
        if (input.input.baseRevisionId !== (current?.id ?? null)) {
          throw new IpcError(
            "revision_conflict",
            "This document changed since you opened it. Reopen it to continue.",
          );
        }
        if (
          current &&
          sameContent(project.revisionContent[current.id] ?? "", input.input.contentJson)
        ) {
          delete project.drafts[document.id];
          this.save();
          return current;
        }
        const timestamp = now();
        const revision: RevisionSummary = {
          id: id(),
          documentId: document.id,
          revisionNumber: (current?.revisionNumber ?? 0) + 1,
          wordCount: contentWordCount(input.input.contentJson),
          reason: input.input.reason,
          contentHash: hashContent(input.input.contentJson),
          createdAt: timestamp,
          isCurrent: true,
        };
        for (const existing of revisions) existing.isCurrent = false;
        revisions.unshift(revision);
        project.revisions[document.id] = revisions;
        project.revisionContent[revision.id] = input.input.contentJson;
        document.wordCount = revision.wordCount;
        document.updatedAt = timestamp;
        delete project.drafts[document.id];
        this.save();
        return revision;
      }
      case "list_revisions": {
        const { documentId } = args as { documentId: string };
        const project = this.currentProject;
        return project.revisions[documentId] ?? [];
      }
      case "get_revision_content": {
        const { revisionId } = args as { revisionId: string };
        const project = this.currentProject;
        for (const [documentId, revisions] of Object.entries(project.revisions)) {
          const revision = revisions.find((entry) => entry.id === revisionId);
          if (revision) {
            return {
              id: revision.id,
              documentId,
              revisionNumber: revision.revisionNumber,
              wordCount: revision.wordCount,
              reason: revision.reason,
              createdAt: revision.createdAt,
              contentJson: project.revisionContent[revision.id] ?? EMPTY_DOCUMENT_JSON,
            } satisfies RevisionContent;
          }
        }
        throw new IpcError("validation_error", "That revision no longer exists.");
      }
      case "create_snapshot": {
        const input = args as { input: CreateSnapshotInput };
        const project = this.currentProject;
        const name = input.input.name.trim();
        if (!name) {
          throw new IpcError("validation_error", "Give this snapshot a name before saving it.");
        }
        const revisions = project.revisions[input.input.documentId] ?? [];
        const revision = input.input.revisionId
          ? revisions.find((entry) => entry.id === input.input.revisionId)
          : revisions[0];
        if (!revision) {
          throw new IpcError(
            "validation_error",
            "Save a revision of this document before creating a snapshot.",
          );
        }
        const snapshot: SnapshotSummary = {
          id: id(),
          documentId: input.input.documentId,
          name,
          revisionId: revision.id,
          revisionNumber: revision.revisionNumber,
          wordCount: revision.wordCount,
          createdAt: now(),
        };
        project.snapshots[input.input.documentId] = [
          snapshot,
          ...(project.snapshots[input.input.documentId] ?? []),
        ];
        this.save();
        return snapshot;
      }
      case "list_snapshots": {
        const { documentId } = args as { documentId: string };
        return this.currentProject.snapshots[documentId] ?? [];
      }
      case "restore_snapshot": {
        const { snapshotId } = args as { snapshotId: string };
        const project = this.currentProject;
        for (const [documentId, snapshots] of Object.entries(project.snapshots)) {
          const snapshot = snapshots.find((entry) => entry.id === snapshotId);
          if (snapshot) {
            const revisions = project.revisions[documentId] ?? [];
            this.invoke("commit_revision", {
              input: {
                documentId,
                contentJson: project.revisionContent[snapshot.revisionId] ?? EMPTY_DOCUMENT_JSON,
                baseRevisionId: revisions[0]?.id ?? null,
                reason: "restore",
              },
            });
            return this.invoke("load_document", { documentId });
          }
        }
        throw new IpcError("validation_error", "That snapshot no longer exists.");
      }
      case "list_entities": {
        const { filter } = args as { filter: EntityFilter };
        const project = this.currentProject;
        const query = filter.query?.trim().toLocaleLowerCase() ?? "";
        return project.entities
          .filter(
            (entity) =>
              entity.status === "active" &&
              (!filter.kind || entity.kind === filter.kind) &&
              (!query ||
                entity.name.toLocaleLowerCase().includes(query) ||
                entity.aliases.some((alias) => alias.name.toLocaleLowerCase().includes(query))),
          )
          .sort((left, right) => left.name.localeCompare(right.name))
          .map((entity) => this.entitySummary(entity));
      }
      case "get_entity": {
        const { entityId } = args as { entityId: string };
        const project = this.currentProject;
        const entity = project.entities.find((entry) => entry.id === entityId);
        if (!entity) {
          throw new IpcError("validation_error", "That entity no longer exists in this project.");
        }
        return this.mockEntityDetail(project, entity);
      }
      case "create_entity": {
        const { input } = args as { input: CreateEntityInput };
        const project = this.currentProject;
        const name = narrativeName(input.name);
        if (!name) throw new IpcError("validation_error", "Give this entity a name.");
        if (name.length > 200) {
          throw new IpcError("validation_error", "This name must be 200 characters or fewer.");
        }
        const timestamp = now();
        const entityId = id();
        const entity: MockEntity = {
          id: entityId,
          kind: input.kind,
          name,
          description: input.description?.trim() ?? "",
          status: "active",
          createdAt: timestamp,
          updatedAt: timestamp,
          archivedAt: null,
          aliases: [
            {
              id: id(),
              entityId,
              name,
              isPrimary: true,
              createdAt: timestamp,
            },
          ],
          facts: [],
        };
        project.entities.push(entity);
        project.updatedAt = timestamp;
        this.save();
        return this.entitySummary(entity);
      }
      case "update_entity": {
        const { input } = args as { input: UpdateEntityInput };
        const project = this.currentProject;
        const entity = project.entities.find((entry) => entry.id === input.entityId);
        if (!entity || entity.status !== "active") {
          throw new IpcError("validation_error", "That entity no longer exists in this project.");
        }
        const name = narrativeName(input.name);
        if (!name) throw new IpcError("validation_error", "Give this entity a name.");
        const normalized = normalizedNarrativeName(name);
        if (
          entity.aliases.some(
            (alias) => !alias.isPrimary && normalizedNarrativeName(alias.name) === normalized,
          )
        ) {
          throw new IpcError(
            "validation_error",
            "An alias with this name already exists on this entity.",
          );
        }
        if (
          entity.kind !== input.kind &&
          project.worldProfiles.some(
            (profile) => profile.entityId === entity.id && !profile.archivedAt,
          )
        ) {
          throw new IpcError(
            "validation_error",
            "A world profile locks this entity kind. Archive the profile before changing the kind.",
          );
        }
        entity.name = name;
        entity.kind = input.kind;
        entity.description = input.description?.trim() ?? "";
        entity.updatedAt = now();
        const primary = entity.aliases.find((alias) => alias.isPrimary);
        if (primary) primary.name = name;
        project.updatedAt = entity.updatedAt;
        this.save();
        return this.entitySummary(entity);
      }
      case "archive_entity": {
        const { entityId } = args as { entityId: string };
        const project = this.currentProject;
        const entity = project.entities.find((entry) => entry.id === entityId);
        if (!entity || entity.status !== "active") {
          throw new IpcError("validation_error", "That entity no longer exists in this project.");
        }
        entity.status = "archived";
        entity.archivedAt = now();
        entity.updatedAt = entity.archivedAt;
        this.save();
        return null;
      }
      case "add_entity_alias": {
        const { input } = args as { input: AddEntityAliasInput };
        const project = this.currentProject;
        const entity = project.entities.find((entry) => entry.id === input.entityId);
        if (!entity || entity.status !== "active") {
          throw new IpcError("validation_error", "That entity no longer exists in this project.");
        }
        const name = narrativeName(input.name);
        if (!name) throw new IpcError("validation_error", "Give this alias a name.");
        const normalized = normalizedNarrativeName(name);
        if (entity.aliases.some((alias) => normalizedNarrativeName(alias.name) === normalized)) {
          throw new IpcError("validation_error", "This entity already uses that name or alias.");
        }
        const alias: MockEntityAlias = {
          id: id(),
          entityId: entity.id,
          name,
          isPrimary: false,
          createdAt: now(),
        };
        entity.aliases.push(alias);
        entity.updatedAt = now();
        this.save();
        return {
          id: alias.id,
          entityId: alias.entityId,
          name: alias.name,
          isPrimary: false,
          otherEntities: this.aliasOwners(project, alias.name, entity.id).map((other) => ({
            id: other.id,
            name: other.name,
            kind: other.kind,
          })),
          createdAt: alias.createdAt,
        } satisfies EntityAlias;
      }
      case "remove_entity_alias": {
        const { aliasId } = args as { aliasId: string };
        const project = this.currentProject;
        const entity = project.entities.find((entry) =>
          entry.aliases.some((alias) => alias.id === aliasId),
        );
        const alias = entity?.aliases.find((entry) => entry.id === aliasId);
        if (!entity || !alias) {
          throw new IpcError("validation_error", "That alias no longer exists.");
        }
        if (alias.isPrimary) {
          throw new IpcError(
            "validation_error",
            "Rename the entity instead of removing its primary name.",
          );
        }
        entity.aliases = entity.aliases.filter((entry) => entry.id !== aliasId);
        entity.updatedAt = now();
        this.save();
        return null;
      }
      case "create_fact": {
        const { input } = args as { input: CreateFactInput };
        const project = this.currentProject;
        const entity = project.entities.find(
          (entry) => entry.id === input.subjectEntityId && entry.status === "active",
        );
        if (!entity) {
          throw new IpcError("validation_error", "That entity no longer exists in this project.");
        }
        const predicate = input.predicate.trim();
        if (!predicate) throw new IpcError("validation_error", "Give this fact a predicate.");
        const objectEntityId = input.objectEntityId ?? null;
        let objectValue = input.objectValue?.trim() || null;
        if (input.valueType === "entity") {
          if (!objectEntityId) {
            throw new IpcError(
              "validation_error",
              "Choose the entity that is the object of this fact.",
            );
          }
          const target = project.entities.find(
            (entry) => entry.id === objectEntityId && entry.status === "active",
          );
          if (!target) {
            throw new IpcError(
              "validation_error",
              "The object entity no longer exists in this project.",
            );
          }
          objectValue = null;
        } else {
          if (objectEntityId) {
            throw new IpcError(
              "validation_error",
              "Choose one object: an entity or a value, not both.",
            );
          }
          if (!objectValue) {
            throw new IpcError("validation_error", "Enter the value for this fact.");
          }
          if (input.valueType === "number" && Number.isNaN(Number(objectValue))) {
            throw new IpcError("validation_error", "Enter a number for this fact.");
          }
          if (input.valueType === "boolean" && objectValue !== "true" && objectValue !== "false") {
            throw new IpcError("validation_error", "Enter true or false for this fact.");
          }
        }
        const timestamp = now();
        entity.facts.push({
          id: id(),
          subjectEntityId: entity.id,
          predicate,
          objectEntityId,
          objectValue,
          valueType: input.valueType,
          frame: input.frame,
          timeline: input.timeline?.trim() || null,
          validFrom: input.validFrom?.trim() || null,
          validTo: input.validTo?.trim() || null,
          temporalNote: input.temporalNote?.trim() || null,
          origin: "author",
          reviewStatus: "unreviewed",
          reviewNote: "",
          confidence: input.confidence ?? null,
          createdAt: timestamp,
          updatedAt: timestamp,
          reviewedAt: null,
          evidence: [],
        });
        entity.updatedAt = timestamp;
        this.save();
        return this.mockFact(project, entity.facts[entity.facts.length - 1]!);
      }
      case "update_fact": {
        const { input } = args as { input: UpdateFactInput };
        const project = this.currentProject;
        let subject: MockEntity | undefined;
        let fact: MockFact | undefined;
        for (const entity of project.entities) {
          const found = entity.facts.find((entry) => entry.id === input.factId);
          if (found) {
            subject = entity;
            fact = found;
            break;
          }
        }
        if (!subject || !fact) {
          throw new IpcError("validation_error", "That fact no longer exists in this project.");
        }
        if (fact.reviewStatus === "superseded") {
          throw new IpcError("validation_error", "A superseded fact cannot be edited.");
        }
        const predicate = input.predicate.trim();
        if (!predicate) throw new IpcError("validation_error", "Give this fact a predicate.");
        const objectEntityId = input.objectEntityId ?? null;
        let objectValue = input.objectValue?.trim() || null;
        if (input.valueType === "entity") {
          if (!objectEntityId) {
            throw new IpcError(
              "validation_error",
              "Choose the entity that is the object of this fact.",
            );
          }
          const target = project.entities.find(
            (entry) => entry.id === objectEntityId && entry.status === "active",
          );
          if (!target) {
            throw new IpcError(
              "validation_error",
              "The object entity no longer exists in this project.",
            );
          }
          objectValue = null;
        } else {
          if (objectEntityId) {
            throw new IpcError(
              "validation_error",
              "Choose one object: an entity or a value, not both.",
            );
          }
          if (!objectValue) {
            throw new IpcError("validation_error", "Enter the value for this fact.");
          }
          if (input.valueType === "number" && Number.isNaN(Number(objectValue))) {
            throw new IpcError("validation_error", "Enter a number for this fact.");
          }
          if (input.valueType === "boolean" && objectValue !== "true" && objectValue !== "false") {
            throw new IpcError("validation_error", "Enter true or false for this fact.");
          }
        }
        fact.predicate = predicate;
        fact.objectEntityId = objectEntityId;
        fact.objectValue = objectValue;
        fact.valueType = input.valueType;
        fact.frame = input.frame;
        fact.timeline = input.timeline?.trim() || null;
        fact.validFrom = input.validFrom?.trim() || null;
        fact.validTo = input.validTo?.trim() || null;
        fact.temporalNote = input.temporalNote?.trim() || null;
        fact.confidence = input.confidence ?? null;
        fact.reviewStatus = "unreviewed";
        fact.reviewNote = "";
        fact.reviewedAt = null;
        fact.updatedAt = now();
        subject.updatedAt = fact.updatedAt;
        this.save();
        return this.mockFact(project, fact);
      }
      case "review_fact": {
        const { input } = args as { input: ReviewFactInput };
        const project = this.currentProject;
        let fact: MockFact | undefined;
        for (const entity of project.entities) {
          fact = entity.facts.find((entry) => entry.id === input.factId);
          if (fact) break;
        }
        if (!fact) {
          throw new IpcError("validation_error", "That fact no longer exists in this project.");
        }
        if (fact.reviewStatus === "superseded") {
          throw new IpcError("validation_error", "A superseded fact cannot be reviewed again.");
        }
        fact.reviewStatus = input.status;
        fact.reviewNote = input.note?.trim() ?? "";
        fact.reviewedAt = input.status === "unreviewed" ? null : now();
        fact.updatedAt = now();
        this.save();
        return this.mockFact(project, fact);
      }
      case "link_fact_evidence": {
        const { input } = args as { input: LinkEvidenceInput };
        const project = this.currentProject;
        let fact: MockFact | undefined;
        for (const entity of project.entities) {
          fact = entity.facts.find((entry) => entry.id === input.factId);
          if (fact) break;
        }
        if (!fact) {
          throw new IpcError("validation_error", "That fact no longer exists in this project.");
        }
        const document = project.documents.find((entry) => entry.id === input.documentId);
        if (!document) {
          throw new IpcError("validation_error", "Choose an active document from this project.");
        }
        const revision = (project.revisions[document.id] ?? []).find(
          (entry) => entry.id === input.revisionId,
        );
        if (!revision) {
          throw new IpcError("validation_error", "Choose a committed revision from this project.");
        }
        const block = blockTextAt(
          project.revisionContent[revision.id] ?? EMPTY_DOCUMENT_JSON,
          input.blockIndex,
        );
        if (!block) {
          throw new IpcError("validation_error", "The selected source block no longer exists.");
        }
        const chars = [...block];
        const start = input.charStart ?? 0;
        const end = input.charEnd ?? chars.length;
        if (start > end || end > chars.length) {
          throw new IpcError(
            "validation_error",
            "The evidence range is outside the selected block.",
          );
        }
        const excerpt = chars.slice(start, end).join("");
        if (!excerpt.trim()) {
          throw new IpcError("validation_error", "The evidence range is empty.");
        }
        fact.evidence.push({
          id: id(),
          documentId: document.id,
          revisionId: revision.id,
          blockIndex: input.blockIndex,
          charStart: input.charStart ?? null,
          charEnd: input.charEnd ?? null,
          excerpt,
          excerptHash: hashContent(excerpt),
          createdAt: now(),
        });
        fact.updatedAt = now();
        this.save();
        return this.mockFact(project, fact);
      }
      case "unlink_fact_evidence": {
        const { factId, evidenceId } = args as { factId: string; evidenceId: string };
        const project = this.currentProject;
        let fact: MockFact | undefined;
        for (const entity of project.entities) {
          fact = entity.facts.find((entry) => entry.id === factId);
          if (fact) break;
        }
        if (!fact) {
          throw new IpcError("validation_error", "That fact no longer exists in this project.");
        }
        if (!fact.evidence.some((entry) => entry.id === evidenceId)) {
          throw new IpcError("validation_error", "That evidence is not linked to this fact.");
        }
        fact.evidence = fact.evidence.filter((entry) => entry.id !== evidenceId);
        fact.updatedAt = now();
        this.save();
        return this.mockFact(project, fact);
      }
      case "get_narrative_structure": {
        const project = this.currentProject;
        const structure = mockNarrativeStructure(project);
        this.save();
        return structure;
      }
      case "get_story_map": {
        return this.storyMap(this.currentProject);
      }
      case "get_location_map": {
        const project = this.currentProject;
        return getMockLocationMap(
          project,
          (profile) => this.mockWorldProfile(project, profile),
          (entry) => this.mockEvidence(project, entry),
        );
      }
      case "save_location_map_placement": {
        const { input } = args as { input: SaveLocationMapPlacementInput };
        const project = this.currentProject;
        const result = saveMockLocationMapPlacement(project, input);
        this.save();
        return result;
      }
      case "clear_location_map_placement": {
        const { entityId } = args as { entityId: string };
        const project = this.currentProject;
        clearMockLocationMapPlacement(project, entityId);
        this.save();
        return null;
      }
      case "create_narrative_frame": {
        const { input } = args as { input: CreateNarrativeFrameInput };
        const project = this.currentProject;
        ensureMockNarrativeDefaults(project);
        const parentId = input.parentId ?? null;
        if (parentId) activeMockFrame(project, parentId);
        const label = narrativeLabel(input.label);
        assertUniqueFrameLabel(project, parentId, label);
        const timestamp = now();
        const frame: MockNarrativeFrame = {
          id: id(),
          parentId,
          label,
          normalizedLabel: label.toLocaleLowerCase(),
          kind: input.kind,
          description: input.description?.trim() ?? "",
          sortOrder: project.narrativeFrames.filter(
            (entry) => !entry.archivedAt && (entry.parentId ?? null) === parentId,
          ).length,
          isDefault: false,
          createdAt: timestamp,
          updatedAt: timestamp,
          archivedAt: null,
        };
        project.narrativeFrames.push(frame);
        project.updatedAt = timestamp;
        this.save();
        return { ...frame };
      }
      case "update_narrative_frame": {
        const { input } = args as { input: UpdateNarrativeFrameInput };
        const project = this.currentProject;
        const frame = activeMockFrame(project, input.frameId);
        const parentId = input.parentId ?? null;
        if (frame.isDefault && (parentId !== null || input.kind !== "objective")) {
          throw new IpcError(
            "validation_error",
            "The default frame must stay an objective root frame.",
          );
        }
        if (parentId) {
          activeMockFrame(project, parentId);
          assertNoFrameCycle(project, frame.id, parentId);
        }
        const label = narrativeLabel(input.label);
        assertUniqueFrameLabel(project, parentId, label, frame.id);
        frame.parentId = parentId;
        frame.label = label;
        frame.normalizedLabel = label.toLocaleLowerCase();
        frame.kind = input.kind;
        frame.description = input.description?.trim() ?? "";
        frame.updatedAt = now();
        project.updatedAt = frame.updatedAt;
        this.save();
        return { ...frame };
      }
      case "set_default_narrative_frame": {
        const { frameId } = args as { frameId: string };
        const project = this.currentProject;
        const frame = activeMockFrame(project, frameId);
        if (frame.parentId || frame.kind !== "objective") {
          throw new IpcError(
            "validation_error",
            "Choose an active objective root frame as the default.",
          );
        }
        for (const entry of project.narrativeFrames) entry.isDefault = false;
        frame.isDefault = true;
        frame.updatedAt = now();
        project.updatedAt = frame.updatedAt;
        this.save();
        return { ...frame };
      }
      case "archive_narrative_frame": {
        const { frameId } = args as { frameId: string };
        const project = this.currentProject;
        const frame = activeMockFrame(project, frameId);
        if (frame.isDefault) {
          throw new IpcError(
            "validation_error",
            "Set another default frame before archiving this one.",
          );
        }
        const children = project.narrativeFrames.filter(
          (entry) => !entry.archivedAt && entry.parentId === frame.id,
        ).length;
        if (children > 0) {
          throw new IpcError("validation_error", "Archive the child frames first.");
        }
        frame.archivedAt = now();
        frame.updatedAt = frame.archivedAt;
        this.save();
        return null;
      }
      case "create_narrative_timeline": {
        const { input } = args as { input: CreateNarrativeTimelineInput };
        const project = this.currentProject;
        ensureMockNarrativeDefaults(project);
        const parentId = input.parentId ?? null;
        if (input.kind === "branch" && !parentId) {
          throw new IpcError("validation_error", "Choose a parent timeline for this branch.");
        }
        if (parentId) activeMockTimeline(project, parentId);
        const label = narrativeLabel(input.label);
        assertUniqueTimelineLabel(project, parentId, label);
        const timestamp = now();
        const timeline: MockNarrativeTimeline = {
          id: id(),
          parentId,
          label,
          normalizedLabel: label.toLocaleLowerCase(),
          kind: input.kind,
          description: input.description?.trim() ?? "",
          sortOrder: project.narrativeTimelines.filter(
            (entry) => !entry.archivedAt && (entry.parentId ?? null) === parentId,
          ).length,
          createdAt: timestamp,
          updatedAt: timestamp,
          archivedAt: null,
        };
        project.narrativeTimelines.push(timeline);
        project.updatedAt = timestamp;
        this.save();
        return { ...timeline };
      }
      case "update_narrative_timeline": {
        const { input } = args as { input: UpdateNarrativeTimelineInput };
        const project = this.currentProject;
        const timeline = activeMockTimeline(project, input.timelineId);
        const parentId = input.parentId ?? null;
        if (input.kind === "branch" && !parentId) {
          throw new IpcError("validation_error", "Choose a parent timeline for this branch.");
        }
        if (parentId) {
          activeMockTimeline(project, parentId);
          assertNoTimelineCycle(project, timeline.id, parentId);
        }
        const label = narrativeLabel(input.label);
        assertUniqueTimelineLabel(project, parentId, label, timeline.id);
        timeline.parentId = parentId;
        timeline.label = label;
        timeline.normalizedLabel = label.toLocaleLowerCase();
        timeline.kind = input.kind;
        timeline.description = input.description?.trim() ?? "";
        timeline.updatedAt = now();
        project.updatedAt = timeline.updatedAt;
        this.save();
        return { ...timeline };
      }
      case "archive_narrative_timeline": {
        const { timelineId } = args as { timelineId: string };
        const project = this.currentProject;
        const timeline = activeMockTimeline(project, timelineId);
        const children = project.narrativeTimelines.filter(
          (entry) => !entry.archivedAt && entry.parentId === timeline.id,
        ).length;
        if (children > 0) {
          throw new IpcError("validation_error", "Archive the child branches first.");
        }
        timeline.archivedAt = now();
        timeline.updatedAt = timeline.archivedAt;
        this.save();
        return null;
      }
      case "list_entity_relationships": {
        const { entityId } = args as { entityId: string };
        const project = this.currentProject;
        if (!project.entities.some((entry) => entry.id === entityId)) {
          throw new IpcError("validation_error", "That entity no longer exists in this project.");
        }
        return this.entityRelationships(project, entityId);
      }
      case "create_relationship": {
        const { input } = args as { input: CreateRelationshipInput };
        const project = this.currentProject;
        const source = project.entities.find(
          (entry) => entry.id === input.sourceEntityId && entry.status === "active",
        );
        const target = project.entities.find(
          (entry) => entry.id === input.targetEntityId && entry.status === "active",
        );
        if (!source || !target) {
          throw new IpcError("validation_error", "Choose active entities from this project.");
        }
        if (source.id === target.id) {
          throw new IpcError(
            "validation_error",
            "A relationship must connect two different entities.",
          );
        }
        const timestamp = now();
        const relationship: MockRelationship = {
          id: id(),
          sourceEntityId: source.id,
          targetEntityId: target.id,
          relationKind: relationshipKind(input.relationKind),
          label: relationshipLabel(input.label),
          inverseLabel: input.direction === "symmetric" ? null : input.inverseLabel?.trim() || null,
          direction: input.direction,
          frame: input.frame,
          timeline: input.timeline?.trim() || null,
          validFrom: input.validFrom?.trim() || null,
          validTo: input.validTo?.trim() || null,
          confidence: input.confidence ?? null,
          origin: "author",
          reviewStatus: "unreviewed",
          reviewNote: "",
          createdAt: timestamp,
          updatedAt: timestamp,
          reviewedAt: null,
          archivedAt: null,
          evidence: [],
        };
        project.relationships.push(relationship);
        project.updatedAt = timestamp;
        this.save();
        return this.mockRelationship(project, relationship);
      }
      case "update_relationship": {
        const { input } = args as { input: UpdateRelationshipInput };
        const project = this.currentProject;
        const relationship = project.relationships.find(
          (entry) => entry.id === input.relationshipId && !entry.archivedAt,
        );
        if (!relationship) {
          throw new IpcError(
            "validation_error",
            "That relationship no longer exists in this project.",
          );
        }
        if (relationship.reviewStatus === "superseded") {
          throw new IpcError("validation_error", "A superseded relationship cannot be edited.");
        }
        const target = project.entities.find(
          (entry) => entry.id === input.targetEntityId && entry.status === "active",
        );
        if (!target) {
          throw new IpcError("validation_error", "Choose active entities from this project.");
        }
        if (target.id === relationship.sourceEntityId) {
          throw new IpcError(
            "validation_error",
            "A relationship must connect two different entities.",
          );
        }
        relationship.targetEntityId = target.id;
        relationship.relationKind = relationshipKind(input.relationKind);
        relationship.label = relationshipLabel(input.label);
        relationship.inverseLabel =
          input.direction === "symmetric" ? null : input.inverseLabel?.trim() || null;
        relationship.direction = input.direction;
        relationship.frame = input.frame;
        relationship.timeline = input.timeline?.trim() || null;
        relationship.validFrom = input.validFrom?.trim() || null;
        relationship.validTo = input.validTo?.trim() || null;
        relationship.confidence = input.confidence ?? null;
        relationship.reviewStatus = "unreviewed";
        relationship.reviewNote = "";
        relationship.reviewedAt = null;
        relationship.updatedAt = now();
        project.updatedAt = relationship.updatedAt;
        this.save();
        return this.mockRelationship(project, relationship);
      }
      case "review_relationship": {
        const { input } = args as { input: ReviewRelationshipInput };
        const project = this.currentProject;
        const relationship = project.relationships.find(
          (entry) => entry.id === input.relationshipId && !entry.archivedAt,
        );
        if (!relationship) {
          throw new IpcError(
            "validation_error",
            "That relationship no longer exists in this project.",
          );
        }
        if (relationship.reviewStatus === "superseded") {
          throw new IpcError(
            "validation_error",
            "A superseded relationship cannot be reviewed again.",
          );
        }
        relationship.reviewStatus = input.status;
        relationship.reviewNote = input.note?.trim() ?? "";
        relationship.reviewedAt = input.status === "unreviewed" ? null : now();
        relationship.updatedAt = now();
        project.updatedAt = relationship.updatedAt;
        this.save();
        return this.mockRelationship(project, relationship);
      }
      case "archive_relationship": {
        const { relationshipId } = args as { relationshipId: string };
        const project = this.currentProject;
        const relationship = project.relationships.find(
          (entry) => entry.id === relationshipId && !entry.archivedAt,
        );
        if (!relationship) {
          throw new IpcError(
            "validation_error",
            "That relationship no longer exists in this project.",
          );
        }
        relationship.archivedAt = now();
        relationship.updatedAt = relationship.archivedAt;
        project.updatedAt = relationship.updatedAt;
        this.save();
        return null;
      }
      case "link_relationship_evidence": {
        const { input } = args as { input: LinkRelationshipEvidenceInput };
        const project = this.currentProject;
        const relationship = project.relationships.find(
          (entry) => entry.id === input.relationshipId && !entry.archivedAt,
        );
        if (!relationship) {
          throw new IpcError(
            "validation_error",
            "That relationship no longer exists in this project.",
          );
        }
        const document = project.documents.find((entry) => entry.id === input.documentId);
        if (!document) {
          throw new IpcError("validation_error", "Choose an active document from this project.");
        }
        const revision = (project.revisions[document.id] ?? []).find(
          (entry) => entry.id === input.revisionId,
        );
        if (!revision) {
          throw new IpcError("validation_error", "Choose a committed revision from this project.");
        }
        const block = blockTextAt(
          project.revisionContent[revision.id] ?? EMPTY_DOCUMENT_JSON,
          input.blockIndex,
        );
        if (!block) {
          throw new IpcError("validation_error", "The selected source block no longer exists.");
        }
        const chars = [...block];
        const start = input.charStart ?? 0;
        const end = input.charEnd ?? chars.length;
        if (start > end || end > chars.length) {
          throw new IpcError(
            "validation_error",
            "The evidence range is outside the selected block.",
          );
        }
        const excerpt = chars.slice(start, end).join("");
        if (!excerpt.trim()) {
          throw new IpcError("validation_error", "The evidence range is empty.");
        }
        relationship.evidence.push({
          id: id(),
          documentId: document.id,
          revisionId: revision.id,
          blockIndex: input.blockIndex,
          charStart: input.charStart ?? null,
          charEnd: input.charEnd ?? null,
          excerpt,
          excerptHash: hashContent(excerpt),
          createdAt: now(),
        });
        relationship.updatedAt = now();
        this.save();
        return this.mockRelationship(project, relationship);
      }
      case "unlink_relationship_evidence": {
        const { relationshipId, evidenceId } = args as {
          relationshipId: string;
          evidenceId: string;
        };
        const project = this.currentProject;
        const relationship = project.relationships.find((entry) => entry.id === relationshipId);
        if (!relationship) {
          throw new IpcError(
            "validation_error",
            "That relationship no longer exists in this project.",
          );
        }
        if (!relationship.evidence.some((entry) => entry.id === evidenceId)) {
          throw new IpcError(
            "validation_error",
            "That evidence is not linked to this relationship.",
          );
        }
        relationship.evidence = relationship.evidence.filter((entry) => entry.id !== evidenceId);
        relationship.updatedAt = now();
        this.save();
        return this.mockRelationship(project, relationship);
      }
      case "scan_entity_mentions": {
        const project = this.currentProject;
        const result = scanMockMentions(project);
        this.save();
        return result;
      }
      case "scan_scene_event_proposals": {
        const result = scanMockProposals(this.currentProject);
        this.save();
        return result;
      }
      case "list_scene_event_proposals": {
        const { input } = args as { input: ListSceneEventProposalsInput };
        return listMockProposals(this.currentProject, input);
      }
      case "resolve_scene_proposal": {
        const { input } = args as { input: ResolveSceneProposalInput };
        const proposal = resolveMockProposal(this.currentProject, "scene", input);
        this.save();
        return proposal;
      }
      case "resolve_event_proposal": {
        const { input } = args as { input: ResolveEventProposalInput };
        const proposal = resolveMockProposal(this.currentProject, "event", input);
        this.save();
        return proposal;
      }
      case "scan_dialogue_attributions": {
        const result: ScanDialogueAttributionsResult = scanMockDialogue(this.currentProject);
        this.save();
        return result;
      }
      case "list_dialogue_attributions": {
        const { input } = args as { input: ListDialogueAttributionsInput };
        const result: DialogueAttributionList = listMockDialogue(this.currentProject, input);
        return result;
      }
      case "list_review_queue": {
        const { input } = args as { input: ReviewQueueInput };
        const project = this.currentProject;
        const result: ReviewQueueResponse = listMockReviewQueue(
          {
            ...project,
            mentions: project.mentions.map((mention) => mockMentionDto(project, mention)),
          },
          input,
        );
        return result;
      }
      case "scan_continuity": {
        const result: ScanContinuityResult = scanMockContinuity(this.currentProject);
        this.save();
        return result;
      }
      case "list_continuity_findings": {
        const { input } = args as { input: ListContinuityFindingsInput };
        const result: ContinuityFindingList = listMockContinuity(this.currentProject, input);
        return result;
      }
      case "resolve_continuity_finding": {
        const { input } = args as { input: ResolveContinuityFindingInput };
        const result: ContinuityFinding = resolveMockContinuity(this.currentProject, input);
        this.save();
        return result;
      }
      case "resolve_dialogue_attribution": {
        const { input } = args as { input: ResolveDialogueAttributionInput };
        const result: DialogueAttribution = resolveMockDialogueAttribution(
          this.currentProject,
          input,
        );
        this.save();
        return result;
      }
      case "list_entity_mentions": {
        const { input } = args as { input: ListEntityMentionsInput };
        return mockMentionList(this.currentProject, input);
      }
      case "resolve_entity_mention": {
        const { input } = args as { input: ResolveEntityMentionInput };
        const project = this.currentProject;
        const mention = project.mentions.find((entry) => entry.id === input.mentionId);
        if (!mention) {
          throw new IpcError("validation_error", "That mention no longer exists in this project.");
        }
        const document = project.documents.find((entry) => entry.id === mention.documentId);
        const currentRevision = document ? project.revisions[document.id]?.[0] : undefined;
        if (!document || currentRevision?.id !== mention.revisionId) {
          throw new IpcError(
            "validation_error",
            "That mention belongs to an older revision. Scan the project again.",
          );
        }
        if (mention.status === "rejected") {
          throw new IpcError("validation_error", "A rejected mention is final in this version.");
        }
        const note = input.note?.trim() ?? "";
        if (note.length > 1_000) {
          throw new IpcError("validation_error", "Review notes must be 1000 characters or fewer.");
        }
        if (
          [...note].some(
            (character) => /\p{Cc}/u.test(character) && character !== "\n" && character !== "\t",
          )
        ) {
          throw new IpcError(
            "validation_error",
            "The review note contains unsupported control characters.",
          );
        }
        if (input.action === "confirm") {
          if (!input.entityId) {
            throw new IpcError("validation_error", "Choose an entity before confirming.");
          }
          const candidate = mention.candidates.find((entry) => entry.entityId === input.entityId);
          const entity = project.entities.find(
            (entry) => entry.id === input.entityId && entry.status === "active",
          );
          if (!candidate || !entity) {
            throw new IpcError(
              "validation_error",
              "That entity is not an active candidate for this mention.",
            );
          }
          mention.status = "confirmed";
          mention.confirmedEntityId = entity.id;
        } else {
          mention.status = "rejected";
          mention.confirmedEntityId = null;
        }
        mention.reviewNote = note;
        mention.reviewedAt = now();
        project.updatedAt = mention.reviewedAt;
        this.save();
        return mockMentionDto(project, mention);
      }
      case "get_project_style_profile":
        return this.currentProject.styleProfile;
      case "update_project_style_profile": {
        const { input } = args as { input: UpdateProjectStyleProfileInput };
        if (!STYLE_POINTS_OF_VIEW.includes(input.pointOfView)) {
          throw new IpcError("validation_error", "Choose a valid point of view.");
        }
        if (!STYLE_TENSES.includes(input.tense)) {
          throw new IpcError("validation_error", "Choose a valid narrative tense.");
        }
        if (!STYLE_DISTANCES.includes(input.narrativeDistance)) {
          throw new IpcError("validation_error", "Choose a valid narrative distance.");
        }
        const project = this.currentProject;
        const timestamp = now();
        const profile: ProjectStyleProfile = {
          projectId: project.id,
          audience: styleLine(input.audience, "Audience", 120),
          genres: styleGenres(input.genres),
          pointOfView: input.pointOfView,
          tense: input.tense,
          narrativeDistance: input.narrativeDistance,
          voiceNotes: styleText(input.voiceNotes, "Voice notes"),
          stylePreferences: styleText(input.stylePreferences, "Style preferences"),
          avoidList: styleText(input.avoidList, "Avoid list"),
          contentBoundaries: styleText(input.contentBoundaries, "Content boundaries"),
          createdAt: project.styleProfile?.createdAt ?? timestamp,
          updatedAt: timestamp,
        };
        project.styleProfile = profile;
        project.updatedAt = timestamp;
        this.save();
        return profile;
      }
      case "get_world_profile": {
        const { entityId } = args as { entityId: string };
        const project = this.currentProject;
        const entity = project.entities.find(
          (entry) => entry.id === entityId && entry.status === "active",
        );
        if (!entity) {
          throw new IpcError("validation_error", "That entity no longer exists in this project.");
        }
        worldProfileKind(entity);
        const profile = project.worldProfiles.find(
          (entry) => entry.entityId === entityId && !entry.archivedAt,
        );
        return profile ? this.mockWorldProfile(project, profile) : null;
      }
      case "create_world_profile": {
        const { input } = args as { input: CreateWorldProfileInput };
        const project = this.currentProject;
        const entity = project.entities.find(
          (entry) => entry.id === input.entityId && entry.status === "active",
        );
        if (!entity) {
          throw new IpcError("validation_error", "Choose an active entity from this project.");
        }
        const kind = worldProfileKind(entity);
        if (
          project.worldProfiles.some(
            (profile) => profile.entityId === entity.id && !profile.archivedAt,
          )
        ) {
          throw new IpcError(
            "validation_error",
            "This entity already has an active world profile.",
          );
        }
        const parentEntityId = input.parentEntityId?.trim() || null;
        const seatEntityId = input.seatEntityId?.trim() || null;
        validateWorldProfileRelations(project, entity.id, kind, parentEntityId, seatEntityId);
        const timestamp = now();
        const profile: MockWorldProfile = {
          id: id(),
          entityId: entity.id,
          kind,
          parentEntityId,
          seatEntityId,
          summary: narrativeSummary(input.summary, "world profile"),
          details: worldDetails(input.details),
          foundedLabel: optionalLine(input.foundedLabel, "The founded label"),
          dissolvedLabel: optionalLine(input.dissolvedLabel, "The dissolved label"),
          reviewStatus: "unreviewed",
          reviewNote: "",
          createdAt: timestamp,
          updatedAt: timestamp,
          reviewedAt: null,
          archivedAt: null,
          evidence: [],
        };
        project.worldProfiles.push(profile);
        project.updatedAt = timestamp;
        this.save();
        return this.mockWorldProfile(project, profile);
      }
      case "update_world_profile": {
        const { input } = args as { input: UpdateWorldProfileInput };
        const project = this.currentProject;
        const profile = activeMockWorldProfile(project, input.profileId);
        if (profile.reviewStatus === "superseded") {
          throw new IpcError("validation_error", "A superseded world profile cannot be edited.");
        }
        const parentEntityId = input.parentEntityId?.trim() || null;
        const seatEntityId = input.seatEntityId?.trim() || null;
        validateWorldProfileRelations(
          project,
          profile.entityId,
          profile.kind,
          parentEntityId,
          seatEntityId,
        );
        profile.parentEntityId = parentEntityId;
        profile.seatEntityId = seatEntityId;
        profile.summary = narrativeSummary(input.summary, "world profile");
        profile.details = worldDetails(input.details);
        profile.foundedLabel = optionalLine(input.foundedLabel, "The founded label");
        profile.dissolvedLabel = optionalLine(input.dissolvedLabel, "The dissolved label");
        profile.reviewStatus = "unreviewed";
        profile.reviewNote = "";
        profile.reviewedAt = null;
        profile.updatedAt = now();
        project.updatedAt = profile.updatedAt;
        this.save();
        return this.mockWorldProfile(project, profile);
      }
      case "review_world_profile": {
        const { input } = args as { input: ReviewWorldProfileInput };
        const project = this.currentProject;
        const profile = activeMockWorldProfile(project, input.profileId);
        if (profile.reviewStatus === "superseded") {
          throw new IpcError(
            "validation_error",
            "A superseded world profile cannot be reviewed again.",
          );
        }
        const note = input.note?.trim() ?? "";
        if (note.length > 1_000) {
          throw new IpcError("validation_error", "Review notes must be 1000 characters or fewer.");
        }
        profile.reviewStatus = input.status;
        profile.reviewNote = note;
        profile.reviewedAt = input.status === "unreviewed" ? null : now();
        profile.updatedAt = now();
        project.updatedAt = profile.updatedAt;
        this.save();
        return this.mockWorldProfile(project, profile);
      }
      case "archive_world_profile": {
        const { profileId } = args as { profileId: string };
        const project = this.currentProject;
        const profile = activeMockWorldProfile(project, profileId);
        profile.archivedAt = now();
        profile.updatedAt = profile.archivedAt;
        project.updatedAt = profile.updatedAt;
        this.save();
        return null;
      }
      case "link_world_profile_evidence": {
        const { input } = args as { input: LinkWorldProfileEvidenceInput };
        const project = this.currentProject;
        const profile = activeMockWorldProfile(project, input.profileId);
        const document = project.documents.find((entry) => entry.id === input.documentId);
        if (!document) {
          throw new IpcError("validation_error", "Choose an active document from this project.");
        }
        const revision = (project.revisions[document.id] ?? []).find(
          (entry) => entry.id === input.revisionId,
        );
        if (!revision) {
          throw new IpcError("validation_error", "Choose a committed revision from this project.");
        }
        const block = blockTextAt(
          project.revisionContent[revision.id] ?? EMPTY_DOCUMENT_JSON,
          input.blockIndex,
        );
        if (!block) {
          throw new IpcError("validation_error", "The selected source block no longer exists.");
        }
        const chars = [...block];
        const start = input.charStart ?? 0;
        const end = input.charEnd ?? chars.length;
        if (start > end || end > chars.length) {
          throw new IpcError(
            "validation_error",
            "The evidence range is outside the selected block.",
          );
        }
        const excerpt = chars.slice(start, end).join("");
        if (!excerpt.trim()) {
          throw new IpcError("validation_error", "The evidence range is empty.");
        }
        const duplicate = profile.evidence.some(
          (entry) =>
            entry.documentId === document.id &&
            entry.revisionId === revision.id &&
            entry.blockIndex === input.blockIndex &&
            entry.charStart === (input.charStart ?? null) &&
            entry.charEnd === (input.charEnd ?? null),
        );
        if (duplicate) {
          throw new IpcError(
            "validation_error",
            "That source passage is already attached to this profile.",
          );
        }
        profile.evidence.push({
          id: id(),
          documentId: document.id,
          revisionId: revision.id,
          blockIndex: input.blockIndex,
          charStart: input.charStart ?? null,
          charEnd: input.charEnd ?? null,
          excerpt,
          excerptHash: hashContent(excerpt),
          createdAt: now(),
        });
        profile.updatedAt = now();
        project.updatedAt = profile.updatedAt;
        this.save();
        return this.mockWorldProfile(project, profile);
      }
      case "unlink_world_profile_evidence": {
        const { profileId, evidenceId } = args as { profileId: string; evidenceId: string };
        const project = this.currentProject;
        const profile = activeMockWorldProfile(project, profileId);
        if (!profile.evidence.some((entry) => entry.id === evidenceId)) {
          throw new IpcError(
            "validation_error",
            "That evidence is not linked to this world profile.",
          );
        }
        profile.evidence = profile.evidence.filter((entry) => entry.id !== evidenceId);
        profile.updatedAt = now();
        project.updatedAt = profile.updatedAt;
        this.save();
        return this.mockWorldProfile(project, profile);
      }
      case "get_character_profile": {
        const { entityId } = args as { entityId: string };
        const project = this.currentProject;
        return getMockCharacterProfile(project, entityId, (entry) =>
          this.mockEvidence(project, entry),
        );
      }
      case "save_character_profile": {
        const { input } = args as { input: SaveCharacterProfileInput };
        const project = this.currentProject;
        const profile = saveMockCharacterProfile(project, input, (entry) =>
          this.mockEvidence(project, entry),
        );
        this.save();
        return profile;
      }
      case "link_character_profile_evidence": {
        const { input } = args as { input: LinkCharacterProfileEvidenceInput };
        const project = this.currentProject;
        const profile = linkMockCharacterProfileEvidence(project, input, (entry) =>
          this.mockEvidence(project, entry),
        );
        this.save();
        return profile;
      }
      case "unlink_character_profile_evidence": {
        const { profileId, evidenceId } = args as { profileId: string; evidenceId: string };
        const project = this.currentProject;
        const profile = unlinkMockCharacterProfileEvidence(
          project,
          profileId,
          evidenceId,
          (entry) => this.mockEvidence(project, entry),
        );
        this.save();
        return profile;
      }
      case "list_character_states": {
        const { entityId } = args as { entityId: string };
        const project = this.currentProject;
        return listMockCharacterStates(project, entityId, (entry) =>
          this.mockEvidence(project, entry),
        );
      }
      case "save_character_state": {
        const { input } = args as { input: SaveCharacterStateInput };
        const project = this.currentProject;
        const state = saveMockCharacterState(project, input, (entry) =>
          this.mockEvidence(project, entry),
        );
        this.save();
        return state;
      }
      case "archive_character_state": {
        const { stateId } = args as { stateId: string };
        const project = this.currentProject;
        const result = archiveMockCharacterState(project, stateId);
        this.save();
        return result;
      }
      case "link_character_state_evidence": {
        const { input } = args as { input: LinkCharacterStateEvidenceInput };
        const project = this.currentProject;
        const state = linkMockCharacterStateEvidence(project, input, (entry) =>
          this.mockEvidence(project, entry),
        );
        this.save();
        return state;
      }
      case "unlink_character_state_evidence": {
        const { stateId, evidenceId } = args as { stateId: string; evidenceId: string };
        const project = this.currentProject;
        const state = unlinkMockCharacterStateEvidence(project, stateId, evidenceId, (entry) =>
          this.mockEvidence(project, entry),
        );
        this.save();
        return state;
      }
      case "list_character_knowledge": {
        const { entityId } = args as { entityId: string };
        const project = this.currentProject;
        return listMockCharacterKnowledge(project, entityId, (entry) =>
          this.mockEvidence(project, entry),
        );
      }
      case "save_character_knowledge": {
        const { input } = args as { input: SaveCharacterKnowledgeInput };
        const project = this.currentProject;
        const result = saveMockCharacterKnowledge(project, input, (entry) =>
          this.mockEvidence(project, entry),
        );
        this.save();
        return result;
      }
      case "review_character_knowledge": {
        const { input } = args as { input: ReviewCharacterKnowledgeInput };
        const project = this.currentProject;
        const result = reviewMockCharacterKnowledge(project, input, (entry) =>
          this.mockEvidence(project, entry),
        );
        this.save();
        return result;
      }
      case "archive_character_knowledge": {
        const { knowledgeId } = args as { knowledgeId: string };
        const project = this.currentProject;
        const result = archiveMockCharacterKnowledge(project, knowledgeId);
        this.save();
        return result;
      }
      case "link_character_knowledge_evidence": {
        const { input } = args as { input: LinkCharacterKnowledgeEvidenceInput };
        const project = this.currentProject;
        const result = linkMockCharacterKnowledgeEvidence(project, input, (entry) =>
          this.mockEvidence(project, entry),
        );
        this.save();
        return result;
      }
      case "unlink_character_knowledge_evidence": {
        const { knowledgeId, evidenceId } = args as { knowledgeId: string; evidenceId: string };
        const project = this.currentProject;
        const result = unlinkMockCharacterKnowledgeEvidence(
          project,
          knowledgeId,
          evidenceId,
          (entry) => this.mockEvidence(project, entry),
        );
        this.save();
        return result;
      }
      case "list_world_transitions": {
        const { entityId, eventId } = args as {
          entityId?: string | null;
          eventId?: string | null;
        };
        const project = this.currentProject;
        return listMockWorldTransitions(project, entityId ?? null, eventId ?? null, (entry) =>
          this.mockEvidence(project, entry),
        );
      }
      case "save_world_transition": {
        const { input } = args as { input: SaveWorldTransitionInput };
        const project = this.currentProject;
        const result = saveMockWorldTransition(project, input, (entry) =>
          this.mockEvidence(project, entry),
        );
        this.save();
        return result;
      }
      case "review_world_transition": {
        const { input } = args as { input: ReviewWorldTransitionInput };
        const project = this.currentProject;
        const result = reviewMockWorldTransition(project, input, (entry) =>
          this.mockEvidence(project, entry),
        );
        this.save();
        return result;
      }
      case "archive_world_transition": {
        const { transitionId } = args as { transitionId: string };
        const project = this.currentProject;
        const result = archiveMockWorldTransition(project, transitionId);
        this.save();
        return result;
      }
      case "link_world_transition_evidence": {
        const { input } = args as { input: LinkWorldTransitionEvidenceInput };
        const project = this.currentProject;
        const result = linkMockWorldTransitionEvidence(project, input, (entry) =>
          this.mockEvidence(project, entry),
        );
        this.save();
        return result;
      }
      case "unlink_world_transition_evidence": {
        const { transitionId, evidenceId } = args as {
          transitionId: string;
          evidenceId: string;
        };
        const project = this.currentProject;
        const result = unlinkMockWorldTransitionEvidence(
          project,
          transitionId,
          evidenceId,
          (entry) => this.mockEvidence(project, entry),
        );
        this.save();
        return result;
      }
      case "list_world_rules": {
        const project = this.currentProject;
        return listMockWorldRules(project, (entry) => this.mockEvidence(project, entry));
      }
      case "save_world_rule": {
        const { input } = args as { input: SaveWorldRuleInput };
        const project = this.currentProject;
        const result = saveMockWorldRule(project, input, (entry) =>
          this.mockEvidence(project, entry),
        );
        this.save();
        return result;
      }
      case "review_world_rule": {
        const { input } = args as { input: ReviewWorldRuleInput };
        const project = this.currentProject;
        const result = reviewMockWorldRule(project, input, (entry) =>
          this.mockEvidence(project, entry),
        );
        this.save();
        return result;
      }
      case "archive_world_rule": {
        const { ruleId } = args as { ruleId: string };
        const project = this.currentProject;
        const result = archiveMockWorldRule(project, ruleId);
        this.save();
        return result;
      }
      case "save_world_rule_exception": {
        const { input } = args as { input: SaveWorldRuleExceptionInput };
        const project = this.currentProject;
        const result = saveMockWorldRuleException(project, input, (entry) =>
          this.mockEvidence(project, entry),
        );
        this.save();
        return result;
      }
      case "archive_world_rule_exception": {
        const { exceptionId } = args as { exceptionId: string };
        const project = this.currentProject;
        const result = archiveMockWorldRuleException(project, exceptionId, (entry) =>
          this.mockEvidence(project, entry),
        );
        this.save();
        return result;
      }
      case "save_world_rule_interpretation": {
        const { input } = args as { input: SaveWorldRuleInterpretationInput };
        const project = this.currentProject;
        const result = saveMockWorldRuleInterpretation(project, input, (entry) =>
          this.mockEvidence(project, entry),
        );
        this.save();
        return result;
      }
      case "archive_world_rule_interpretation": {
        const { interpretationId } = args as { interpretationId: string };
        const project = this.currentProject;
        const result = archiveMockWorldRuleInterpretation(project, interpretationId, (entry) =>
          this.mockEvidence(project, entry),
        );
        this.save();
        return result;
      }
      case "link_world_rule_evidence": {
        const { input } = args as { input: LinkWorldRuleEvidenceInput };
        const project = this.currentProject;
        const result = linkMockWorldRuleEvidence(project, input, (entry) =>
          this.mockEvidence(project, entry),
        );
        this.save();
        return result;
      }
      case "unlink_world_rule_evidence": {
        const { ruleId, evidenceId } = args as { ruleId: string; evidenceId: string };
        const project = this.currentProject;
        const result = unlinkMockWorldRuleEvidence(project, ruleId, evidenceId, (entry) =>
          this.mockEvidence(project, entry),
        );
        this.save();
        return result;
      }
      case "list_world_rule_suggestions": {
        const { entityId, eventId } = args as {
          entityId?: string | null;
          eventId?: string | null;
        };
        return listMockWorldRuleSuggestions(this.currentProject, entityId, eventId);
      }
      case "list_social_responses": {
        const { eventId, entityId } = args as {
          eventId?: string | null;
          entityId?: string | null;
        };
        const project = this.currentProject;
        return listMockSocialResponses(project, eventId, entityId, (entry) =>
          this.mockEvidence(project, entry),
        );
      }
      case "save_social_response": {
        const { input } = args as { input: SaveSocialResponseInput };
        const project = this.currentProject;
        const result = saveMockSocialResponse(project, input, (entry) =>
          this.mockEvidence(project, entry),
        );
        this.save();
        return result;
      }
      case "review_social_response": {
        const { input } = args as { input: ReviewSocialResponseInput };
        const project = this.currentProject;
        const result = reviewMockSocialResponse(project, input, (entry) =>
          this.mockEvidence(project, entry),
        );
        this.save();
        return result;
      }
      case "archive_social_response": {
        const { responseId } = args as { responseId: string };
        const project = this.currentProject;
        const result = archiveMockSocialResponse(project, responseId);
        this.save();
        return result;
      }
      case "link_social_response_evidence": {
        const { input } = args as { input: LinkSocialResponseEvidenceInput };
        const project = this.currentProject;
        const result = linkMockSocialResponseEvidence(project, input, (entry) =>
          this.mockEvidence(project, entry),
        );
        this.save();
        return result;
      }
      case "unlink_social_response_evidence": {
        const { responseId, evidenceId } = args as {
          responseId: string;
          evidenceId: string;
        };
        const project = this.currentProject;
        const result = unlinkMockSocialResponseEvidence(project, responseId, evidenceId, (entry) =>
          this.mockEvidence(project, entry),
        );
        this.save();
        return result;
      }
      case "list_visual_assets": {
        return listMockVisualAssets(this.currentProject);
      }
      case "import_visual_asset": {
        const { input } = args as { input: ImportVisualAssetInput };
        const project = this.currentProject;
        const result = importMockVisualAsset(project, input);
        this.save();
        return result;
      }
      case "update_visual_asset": {
        const { input } = args as { input: UpdateVisualAssetInput };
        const project = this.currentProject;
        const result = updateMockVisualAsset(project, input);
        this.save();
        return result;
      }
      case "set_visual_asset_lifecycle": {
        const { input } = args as { input: SetVisualAssetLifecycleInput };
        const project = this.currentProject;
        const result = setMockVisualAssetLifecycle(project, input);
        this.save();
        return result;
      }
      case "review_visual_asset_publication": {
        const { input } = args as { input: ReviewVisualAssetPublicationInput };
        const project = this.currentProject;
        const result = reviewMockVisualAssetPublication(project, input);
        this.save();
        return result;
      }
      case "get_visual_asset_content": {
        const { assetId } = args as { assetId: string };
        return getMockVisualAssetContent(this.currentProject, assetId);
      }
      case "list_visual_boards": {
        return listMockVisualBoards(this.currentProject);
      }
      case "create_visual_board": {
        const { input } = args as { input: CreateVisualBoardInput };
        const project = this.currentProject;
        const result = createMockVisualBoard(project, input);
        this.save();
        return result;
      }
      case "update_visual_board": {
        const { input } = args as { input: UpdateVisualBoardInput };
        const project = this.currentProject;
        const result = updateMockVisualBoard(project, input);
        this.save();
        return result;
      }
      case "delete_visual_board": {
        const { boardId } = args as { boardId: string };
        const project = this.currentProject;
        deleteMockVisualBoard(project, boardId);
        this.save();
        return null;
      }
      case "add_visual_board_item": {
        const { input } = args as { input: AddVisualBoardItemInput };
        const project = this.currentProject;
        const result = addMockVisualBoardItem(project, input);
        this.save();
        return result;
      }
      case "update_visual_board_item": {
        const { input } = args as { input: UpdateVisualBoardItemInput };
        const project = this.currentProject;
        const result = updateMockVisualBoardItem(project, input);
        this.save();
        return result;
      }
      case "move_visual_board_item": {
        const { input } = args as { input: MoveVisualBoardItemInput };
        const project = this.currentProject;
        const result = moveMockVisualBoardItem(project, input);
        this.save();
        return result;
      }
      case "remove_visual_board_item": {
        const { itemId } = args as { itemId: string };
        const project = this.currentProject;
        const result = removeMockVisualBoardItem(project, itemId);
        this.save();
        return result;
      }
      case "list_meaning_records": {
        const project = this.currentProject;
        return listMockMeaningRecords(project, (entry) => this.mockEvidence(project, entry));
      }
      case "save_meaning_record": {
        const { input } = args as { input: SaveMeaningRecordInput };
        const project = this.currentProject;
        const result = saveMockMeaningRecord(project, input, (entry) =>
          this.mockEvidence(project, entry),
        );
        this.save();
        return result;
      }
      case "review_meaning_record": {
        const { input } = args as { input: ReviewMeaningRecordInput };
        const project = this.currentProject;
        const result = reviewMockMeaningRecord(project, input, (entry) =>
          this.mockEvidence(project, entry),
        );
        this.save();
        return result;
      }
      case "archive_meaning_record": {
        const { meaningRecordId } = args as { meaningRecordId: string };
        const project = this.currentProject;
        archiveMockMeaningRecord(project, meaningRecordId);
        this.save();
        return null;
      }
      case "list_research_notes": {
        const project = this.currentProject;
        return listMockResearchNotes(project);
      }
      case "save_research_note": {
        const { input } = args as { input: SaveResearchNoteInput };
        const project = this.currentProject;
        const result = saveMockResearchNote(project, input);
        this.save();
        return result;
      }
      case "archive_research_note": {
        const { noteId } = args as { noteId: string };
        const project = this.currentProject;
        archiveMockResearchNote(project, noteId);
        this.save();
        return null;
      }
      case "list_research_sources": {
        const project = this.currentProject;
        return listMockResearchSources(project);
      }
      case "save_research_source": {
        const { input } = args as { input: SaveResearchSourceInput };
        const project = this.currentProject;
        const result = saveMockResearchSource(project, input);
        this.save();
        return result;
      }
      case "archive_research_source": {
        const { sourceId } = args as { sourceId: string };
        const project = this.currentProject;
        archiveMockResearchSource(project, sourceId);
        this.save();
        return null;
      }
      case "link_meaning_record_evidence": {
        const { input } = args as { input: LinkMeaningRecordEvidenceInput };
        const project = this.currentProject;
        const result = linkMockMeaningRecordEvidence(project, input, (entry) =>
          this.mockEvidence(project, entry),
        );
        this.save();
        return result;
      }
      case "unlink_meaning_record_evidence": {
        const { meaningRecordId, evidenceId } = args as {
          meaningRecordId: string;
          evidenceId: string;
        };
        const project = this.currentProject;
        const result = unlinkMockMeaningRecordEvidence(
          project,
          meaningRecordId,
          evidenceId,
          (entry) => this.mockEvidence(project, entry),
        );
        this.save();
        return result;
      }
      case "get_canon_review_summary": {
        const project = this.currentProject;
        return getMockCanonReviewSummary(project, (entry) => this.mockEvidence(project, entry));
      }
      case "list_canon_review_items": {
        const { input } = args as { input: ListCanonReviewItemsInput };
        const project = this.currentProject;
        return listMockCanonReviewItems(project, input, (entry) =>
          this.mockEvidence(project, entry),
        );
      }
      case "list_reader_reveals": {
        const project = this.currentProject;
        return listMockReaderReveals(project);
      }
      case "save_reader_reveal": {
        const { input } = args as { input: SaveReaderRevealInput };
        const project = this.currentProject;
        const result = saveMockReaderReveal(project, input);
        this.save();
        return result;
      }
      case "archive_reader_reveal": {
        const { revealId } = args as { revealId: string };
        const project = this.currentProject;
        const result = archiveMockReaderReveal(project, revealId);
        this.save();
        return result;
      }
      case "list_scenes": {
        const { documentId } = args as { documentId: string | null };
        const project = this.currentProject;
        if (documentId && !project.documents.some((entry) => entry.id === documentId)) {
          throw new IpcError("validation_error", "That document is not active in this project.");
        }
        return project.scenes
          .filter((scene) => !scene.archivedAt && (!documentId || scene.documentId === documentId))
          .sort((left, right) => {
            const leftDocument = project.documents.find((entry) => entry.id === left.documentId);
            const rightDocument = project.documents.find((entry) => entry.id === right.documentId);
            return (
              (leftDocument?.title ?? "").localeCompare(rightDocument?.title ?? "") ||
              (left.manuscriptOrder ?? Number.MAX_SAFE_INTEGER) -
                (right.manuscriptOrder ?? Number.MAX_SAFE_INTEGER) ||
              left.createdAt.localeCompare(right.createdAt)
            );
          })
          .map((scene) => this.mockScene(project, scene));
      }
      case "create_scene": {
        const { input } = args as { input: CreateSceneInput };
        const project = this.currentProject;
        const title = narrativeTitle(input.title, "scene");
        const summary = narrativeSummary(input.summary, "scene");
        this.requireSceneSource(
          project,
          input.documentId,
          input.revisionId,
          input.startBlock,
          input.endBlock,
        );
        this.validateNarrativeContext(
          project,
          input.frameId,
          input.timelineId,
          input.locationEntityId,
        );
        validateOrder(input.order);
        this.assertOrderAvailable(
          project,
          "scenes",
          input.timelineId,
          "storyOrder",
          input.order.storyOrder,
        );
        this.assertOrderAvailable(
          project,
          "scenes",
          input.timelineId,
          "revealOrder",
          input.order.revealOrder,
        );
        this.assertOrderAvailable(
          project,
          "scenes",
          input.timelineId,
          "manuscriptOrder",
          input.order.manuscriptOrder,
        );
        const timestamp = now();
        const scene: MockScene = {
          id: id(),
          documentId: input.documentId,
          revisionId: input.revisionId,
          startBlock: input.startBlock,
          endBlock: input.endBlock,
          title,
          summary,
          frameId: input.frameId,
          timelineId: input.timelineId,
          locationEntityId: input.locationEntityId,
          storyOrder: input.order.storyOrder,
          revealOrder: input.order.revealOrder,
          manuscriptOrder: input.order.manuscriptOrder,
          reviewStatus: "unreviewed",
          reviewNote: "",
          createdAt: timestamp,
          updatedAt: timestamp,
          reviewedAt: null,
          archivedAt: null,
          participantEntityIds: [],
        };
        project.scenes.push(scene);
        project.updatedAt = timestamp;
        this.save();
        return this.mockScene(project, scene);
      }
      case "update_scene": {
        const { input } = args as { input: UpdateSceneInput };
        const project = this.currentProject;
        const scene = activeMockScene(project, input.sceneId);
        if (scene.reviewStatus === "superseded") {
          throw new IpcError("validation_error", "A superseded scene cannot be edited.");
        }
        const title = narrativeTitle(input.title, "scene");
        const summary = narrativeSummary(input.summary, "scene");
        this.requireSceneSource(
          project,
          input.documentId,
          input.revisionId,
          input.startBlock,
          input.endBlock,
        );
        this.validateNarrativeContext(
          project,
          input.frameId,
          input.timelineId,
          input.locationEntityId,
        );
        validateOrder(input.order);
        for (const [axis, value] of [
          ["storyOrder", input.order.storyOrder],
          ["revealOrder", input.order.revealOrder],
          ["manuscriptOrder", input.order.manuscriptOrder],
        ] as const) {
          this.assertOrderAvailable(
            project,
            "scenes",
            input.timelineId,
            axis,
            value,
            input.sceneId,
          );
        }
        Object.assign(scene, {
          documentId: input.documentId,
          revisionId: input.revisionId,
          startBlock: input.startBlock,
          endBlock: input.endBlock,
          title,
          summary,
          frameId: input.frameId,
          timelineId: input.timelineId,
          locationEntityId: input.locationEntityId,
          storyOrder: input.order.storyOrder,
          revealOrder: input.order.revealOrder,
          manuscriptOrder: input.order.manuscriptOrder,
          reviewStatus: "unreviewed" as const,
          reviewNote: "",
          reviewedAt: null,
          updatedAt: now(),
        });
        project.updatedAt = scene.updatedAt;
        this.save();
        return this.mockScene(project, scene);
      }
      case "review_scene": {
        const { input } = args as { input: ReviewSceneInput };
        const project = this.currentProject;
        const scene = activeMockScene(project, input.sceneId);
        if (scene.reviewStatus === "superseded") {
          throw new IpcError("validation_error", "A superseded scene cannot be reviewed again.");
        }
        scene.reviewStatus = input.status;
        scene.reviewNote = input.note?.trim() ?? "";
        scene.reviewedAt = input.status === "unreviewed" ? null : now();
        scene.updatedAt = now();
        project.updatedAt = scene.updatedAt;
        this.save();
        return this.mockScene(project, scene);
      }
      case "archive_scene": {
        const { sceneId } = args as { sceneId: string };
        const project = this.currentProject;
        const scene = activeMockScene(project, sceneId);
        scene.archivedAt = now();
        scene.updatedAt = scene.archivedAt;
        project.updatedAt = scene.updatedAt;
        this.save();
        return null;
      }
      case "link_scene_participant": {
        const { input } = args as { input: LinkSceneParticipantInput };
        const project = this.currentProject;
        const scene = activeMockScene(project, input.sceneId);
        const entity = project.entities.find(
          (entry) => entry.id === input.entityId && entry.status === "active",
        );
        if (!entity) {
          throw new IpcError("validation_error", "Choose an active entity from this project.");
        }
        if (scene.participantEntityIds.includes(entity.id)) {
          throw new IpcError(
            "validation_error",
            "That participant is already linked to this scene.",
          );
        }
        scene.participantEntityIds.push(entity.id);
        scene.updatedAt = now();
        project.updatedAt = scene.updatedAt;
        this.save();
        return this.mockScene(project, scene);
      }
      case "unlink_scene_participant": {
        const { sceneId, entityId } = args as { sceneId: string; entityId: string };
        const project = this.currentProject;
        const scene = project.scenes.find((entry) => entry.id === sceneId);
        if (!scene) {
          throw new IpcError("validation_error", "That scene no longer exists in this project.");
        }
        if (!scene.participantEntityIds.includes(entityId)) {
          throw new IpcError("validation_error", "That participant is not linked to this scene.");
        }
        scene.participantEntityIds = scene.participantEntityIds.filter(
          (entry) => entry !== entityId,
        );
        scene.updatedAt = now();
        project.updatedAt = scene.updatedAt;
        this.save();
        return this.mockScene(project, scene);
      }
      case "list_events": {
        const project = this.currentProject;
        return project.events
          .filter((event) => !event.archivedAt)
          .sort(
            (left, right) =>
              (left.manuscriptOrder ?? Number.MAX_SAFE_INTEGER) -
                (right.manuscriptOrder ?? Number.MAX_SAFE_INTEGER) ||
              left.createdAt.localeCompare(right.createdAt),
          )
          .map((event) => this.mockEvent(project, event));
      }
      case "create_event": {
        const { input } = args as { input: CreateEventInput };
        const project = this.currentProject;
        const title = narrativeTitle(input.title, "event");
        const summary = narrativeSummary(input.summary, "event");
        this.validateNarrativeContext(
          project,
          input.frameId,
          input.timelineId,
          input.locationEntityId,
        );
        validateOrder(input.order);
        for (const [axis, value] of [
          ["storyOrder", input.order.storyOrder],
          ["revealOrder", input.order.revealOrder],
          ["manuscriptOrder", input.order.manuscriptOrder],
        ] as const) {
          this.assertOrderAvailable(project, "events", input.timelineId, axis, value);
        }
        const timestamp = now();
        const event: MockEvent = {
          id: id(),
          title,
          summary,
          frameId: input.frameId,
          timelineId: input.timelineId,
          locationEntityId: input.locationEntityId,
          timeLabel: optionalLine(input.timeLabel, "The time label"),
          validFrom: optionalLine(input.validFrom, "The valid-from value"),
          validTo: optionalLine(input.validTo, "The valid-to value"),
          storyOrder: input.order.storyOrder,
          revealOrder: input.order.revealOrder,
          manuscriptOrder: input.order.manuscriptOrder,
          reviewStatus: "unreviewed",
          reviewNote: "",
          createdAt: timestamp,
          updatedAt: timestamp,
          reviewedAt: null,
          archivedAt: null,
          participantEntityIds: [],
          sceneIds: [],
          evidence: [],
        };
        project.events.push(event);
        project.updatedAt = timestamp;
        this.save();
        return this.mockEvent(project, event);
      }
      case "update_event": {
        const { input } = args as { input: UpdateEventInput };
        const project = this.currentProject;
        const event = activeMockEvent(project, input.eventId);
        if (event.reviewStatus === "superseded") {
          throw new IpcError("validation_error", "A superseded event cannot be edited.");
        }
        const title = narrativeTitle(input.title, "event");
        const summary = narrativeSummary(input.summary, "event");
        this.validateNarrativeContext(
          project,
          input.frameId,
          input.timelineId,
          input.locationEntityId,
        );
        validateOrder(input.order);
        for (const [axis, value] of [
          ["storyOrder", input.order.storyOrder],
          ["revealOrder", input.order.revealOrder],
          ["manuscriptOrder", input.order.manuscriptOrder],
        ] as const) {
          this.assertOrderAvailable(
            project,
            "events",
            input.timelineId,
            axis,
            value,
            input.eventId,
          );
        }
        Object.assign(event, {
          title,
          summary,
          frameId: input.frameId,
          timelineId: input.timelineId,
          locationEntityId: input.locationEntityId,
          timeLabel: optionalLine(input.timeLabel, "The time label"),
          validFrom: optionalLine(input.validFrom, "The valid-from value"),
          validTo: optionalLine(input.validTo, "The valid-to value"),
          storyOrder: input.order.storyOrder,
          revealOrder: input.order.revealOrder,
          manuscriptOrder: input.order.manuscriptOrder,
          reviewStatus: "unreviewed" as const,
          reviewNote: "",
          reviewedAt: null,
          updatedAt: now(),
        });
        project.updatedAt = event.updatedAt;
        this.save();
        return this.mockEvent(project, event);
      }
      case "review_event": {
        const { input } = args as { input: ReviewEventInput };
        const project = this.currentProject;
        const event = activeMockEvent(project, input.eventId);
        if (event.reviewStatus === "superseded") {
          throw new IpcError("validation_error", "A superseded event cannot be reviewed again.");
        }
        event.reviewStatus = input.status;
        event.reviewNote = input.note?.trim() ?? "";
        event.reviewedAt = input.status === "unreviewed" ? null : now();
        event.updatedAt = now();
        project.updatedAt = event.updatedAt;
        this.save();
        return this.mockEvent(project, event);
      }
      case "archive_event": {
        const { eventId } = args as { eventId: string };
        const project = this.currentProject;
        const event = activeMockEvent(project, eventId);
        event.archivedAt = now();
        event.updatedAt = event.archivedAt;
        project.updatedAt = event.updatedAt;
        this.save();
        return null;
      }
      case "link_event_scene": {
        const { input } = args as { input: LinkEventSceneInput };
        const project = this.currentProject;
        const event = activeMockEvent(project, input.eventId);
        const scene = activeMockScene(project, input.sceneId);
        if (event.sceneIds.includes(scene.id)) {
          throw new IpcError("validation_error", "That scene is already linked to this event.");
        }
        event.sceneIds.push(scene.id);
        event.updatedAt = now();
        project.updatedAt = event.updatedAt;
        this.save();
        return this.mockEvent(project, event);
      }
      case "unlink_event_scene": {
        const { eventId, sceneId } = args as { eventId: string; sceneId: string };
        const project = this.currentProject;
        const event = activeMockEvent(project, eventId);
        if (!event.sceneIds.includes(sceneId)) {
          throw new IpcError("validation_error", "That scene is not linked to this event.");
        }
        event.sceneIds = event.sceneIds.filter((entry) => entry !== sceneId);
        event.updatedAt = now();
        project.updatedAt = event.updatedAt;
        this.save();
        return this.mockEvent(project, event);
      }
      case "link_event_participant": {
        const { input } = args as { input: LinkEventParticipantInput };
        const project = this.currentProject;
        const event = activeMockEvent(project, input.eventId);
        const entity = project.entities.find(
          (entry) => entry.id === input.entityId && entry.status === "active",
        );
        if (!entity) {
          throw new IpcError("validation_error", "Choose an active entity from this project.");
        }
        if (event.participantEntityIds.includes(entity.id)) {
          throw new IpcError(
            "validation_error",
            "That participant is already linked to this event.",
          );
        }
        event.participantEntityIds.push(entity.id);
        event.updatedAt = now();
        project.updatedAt = event.updatedAt;
        this.save();
        return this.mockEvent(project, event);
      }
      case "unlink_event_participant": {
        const { eventId, entityId } = args as { eventId: string; entityId: string };
        const project = this.currentProject;
        const event = activeMockEvent(project, eventId);
        if (!event.participantEntityIds.includes(entityId)) {
          throw new IpcError("validation_error", "That participant is not linked to this event.");
        }
        event.participantEntityIds = event.participantEntityIds.filter(
          (entry) => entry !== entityId,
        );
        event.updatedAt = now();
        project.updatedAt = event.updatedAt;
        this.save();
        return this.mockEvent(project, event);
      }
      case "link_event_evidence": {
        const { input } = args as { input: LinkEventEvidenceInput };
        const project = this.currentProject;
        const event = activeMockEvent(project, input.eventId);
        const document = project.documents.find((entry) => entry.id === input.documentId);
        if (!document) {
          throw new IpcError("validation_error", "Choose an active document from this project.");
        }
        const revision = (project.revisions[document.id] ?? []).find(
          (entry) => entry.id === input.revisionId,
        );
        if (!revision) {
          throw new IpcError("validation_error", "Choose a committed revision from this project.");
        }
        const block = blockTextAt(
          project.revisionContent[revision.id] ?? EMPTY_DOCUMENT_JSON,
          input.blockIndex,
        );
        if (!block) {
          throw new IpcError("validation_error", "The selected source block no longer exists.");
        }
        const chars = [...block];
        const start = input.charStart ?? 0;
        const end = input.charEnd ?? chars.length;
        if (start > end || end > chars.length) {
          throw new IpcError(
            "validation_error",
            "The evidence range is outside the selected block.",
          );
        }
        const excerpt = chars.slice(start, end).join("");
        if (!excerpt.trim()) {
          throw new IpcError("validation_error", "The evidence range is empty.");
        }
        event.evidence.push({
          id: id(),
          documentId: document.id,
          revisionId: revision.id,
          blockIndex: input.blockIndex,
          charStart: input.charStart ?? null,
          charEnd: input.charEnd ?? null,
          excerpt,
          excerptHash: hashContent(excerpt),
          createdAt: now(),
        });
        event.updatedAt = now();
        project.updatedAt = event.updatedAt;
        this.save();
        return this.mockEvent(project, event);
      }
      case "unlink_event_evidence": {
        const { eventId, evidenceId } = args as { eventId: string; evidenceId: string };
        const project = this.currentProject;
        const event = activeMockEvent(project, eventId);
        if (!event.evidence.some((entry) => entry.id === evidenceId)) {
          throw new IpcError("validation_error", "That evidence is not linked to this event.");
        }
        event.evidence = event.evidence.filter((entry) => entry.id !== evidenceId);
        event.updatedAt = now();
        project.updatedAt = event.updatedAt;
        this.save();
        return this.mockEvent(project, event);
      }
      case "list_committed_blocks": {
        const { documentId, revisionId } = args as {
          documentId: string;
          revisionId: string | null;
        };
        const project = this.currentProject;
        const document = project.documents.find((entry) => entry.id === documentId);
        if (!document) {
          throw new IpcError("validation_error", "That document is not active in this project.");
        }
        const revisions = project.revisions[document.id] ?? [];
        const revision = revisionId
          ? revisions.find((entry) => entry.id === revisionId)
          : revisions[0];
        if (!revision) {
          throw new IpcError(
            "validation_error",
            revisionId
              ? "Choose a committed revision from this project."
              : "This document has no committed revision yet.",
          );
        }
        const content = project.revisionContent[revision.id] ?? EMPTY_DOCUMENT_JSON;
        const blocks = (parseEditorDocument(content).content ?? [])
          .map((node, index) => ({ index, text: nodeText(node).trim() }))
          .filter((block) => block.text.length > 0)
          .map((block) => ({
            blockId: `block-${block.index}`,
            blockIndex: block.index,
            text: block.text,
          }));
        return {
          documentId: document.id,
          revisionId: revision.id,
          revisionNumber: revision.revisionNumber,
          blocks,
        } satisfies CommittedBlocks;
      }
      case "get_local_assistant_settings":
        return this.assistant.getSettings();
      case "save_local_assistant_settings": {
        const { settings } = args as { settings: LocalAssistantSettings };
        return this.assistant.saveSettings(settings);
      }
      case "get_project_local_assistant_permission":
        return this.assistant.getPermission();
      case "set_project_local_assistant_permission": {
        const { allowed } = args as { allowed: boolean };
        return this.assistant.setPermission(allowed);
      }
      case "list_local_assistant_templates":
        return this.assistant.listTemplates();
      case "start_local_assistant_run": {
        const { input } = args as { input: StartLocalAssistantRunInput };
        return this.assistant.startRun(input);
      }
      case "cancel_local_assistant_run": {
        const { runId } = args as { runId: string };
        this.assistant.cancelRun(runId);
        return null;
      }
      case "list_local_assistant_runs":
        return this.assistant.listRuns();
      case "list_local_assistant_suggestions":
        return this.assistant.listSuggestions();
      case "dismiss_local_assistant_suggestion": {
        const { suggestionId } = args as { suggestionId: string };
        return this.assistant.dismissSuggestion(suggestionId);
      }
      case "list_advisory_notes": {
        const project = this.currentProject;
        return listMockAdvisoryNotes(project, this.advisoryFreshness(project)) as AdvisoryNoteList;
      }
      case "set_advisory_note_status": {
        const { input } = args as { input: { noteId: string; status: AdvisoryNoteStatus } };
        const project = this.currentProject;
        if (!["open", "intentional", "dismissed"].includes(input.status)) {
          throw new IpcError("validation_error", "Choose a valid advisory note decision.");
        }
        try {
          setMockAdvisoryNoteStatus(project, input.noteId, input.status, now());
        } catch {
          throw new IpcError(
            "validation_error",
            "That advisory note is not available in this project.",
          );
        }
        this.save();
        const refreshed = listMockAdvisoryNotes(
          project,
          this.advisoryFreshness(project),
        ).notes.find((note) => note.id === input.noteId);
        if (!refreshed) {
          throw new IpcError(
            "validation_error",
            "That advisory note is not available in this project.",
          );
        }
        return refreshed;
      }
      default:
        throw new IpcError("unknown_command", `The preview bridge does not implement ${command}.`);
    }
  }
}

let backend: MockBackend | null = null;

export function mockInvoke(command: string, args?: unknown): Promise<unknown> {
  backend ??= new MockBackend();
  try {
    const result = backend.invoke(command, args);
    // Test-only hook: the perf spec holds save_draft open so it can measure
    // keystrokes while an autosave promise is in flight. Production never sets
    // this key.
    if (command === "save_draft") {
      const delay = Number(localStorage.getItem("coauthor.mock-save-delay-ms") ?? 0);
      if (Number.isFinite(delay) && delay > 0) {
        return new Promise((resolve) => window.setTimeout(() => resolve(result), delay));
      }
    }
    return Promise.resolve(result);
  } catch (error) {
    return Promise.reject(error);
  }
}
