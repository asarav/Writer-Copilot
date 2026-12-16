import type { ContextPackageInput, DocumentSummary } from "@writer-copilot/contracts";

export interface ContextRecordFlag {
  key:
    | "includeStyleProfile"
    | "includeBriefMetrics"
    | "includeEntities"
    | "includeFacts"
    | "includeRelationships"
    | "includeScenes"
    | "includeEvents"
    | "includeCharacterStates"
    | "includeKnowledgeBoundaries"
    | "includeContinuity"
    | "includeMeaningRecords"
    | "includeSignals";
  label: string;
  help: string;
}

export const CONTEXT_RECORD_FLAGS: ContextRecordFlag[] = [
  {
    key: "includeStyleProfile",
    label: "Style profile",
    help: "Audience, point of view, tense, voice notes, and boundaries.",
  },
  {
    key: "includeBriefMetrics",
    label: "Editorial brief",
    help: "Derived chapter and project counts from committed revisions.",
  },
  {
    key: "includeEntities",
    label: "Entities",
    help: "Active characters, locations, organizations, objects, and creatures.",
  },
  {
    key: "includeFacts",
    label: "Facts",
    help: "Non-rejected facts on active entities.",
  },
  {
    key: "includeRelationships",
    label: "Relationships",
    help: "Non-rejected relationships between active entities.",
  },
  {
    key: "includeScenes",
    label: "Scenes",
    help: "Active scenes in the selected frame, timeline, and reveal limit.",
  },
  {
    key: "includeEvents",
    label: "Events",
    help: "Active events in the selected frame, timeline, and reveal limit.",
  },
  {
    key: "includeCharacterStates",
    label: "Character profiles and states",
    help: "Character profiles and states in the selected frame and timeline.",
  },
  {
    key: "includeKnowledgeBoundaries",
    label: "Knowledge and reveals",
    help: "Character knowledge and reader reveals tied to the selected chapters.",
  },
  {
    key: "includeContinuity",
    label: "Continuity findings",
    help: "Open, current continuity findings only.",
  },
  {
    key: "includeMeaningRecords",
    label: "Meaning records",
    help: "Themes, motifs, and tonal intent in the selected frame and timeline.",
  },
  {
    key: "includeSignals",
    label: "Editorial signals",
    help: "Open signals on current revisions inside the selected chapters.",
  },
];

export type ContextFlagState = Record<ContextRecordFlag["key"], boolean>;

export function defaultContextFlags(): ContextFlagState {
  return Object.fromEntries(
    CONTEXT_RECORD_FLAGS.map((flag) => [
      flag.key,
      flag.key === "includeStyleProfile" || flag.key === "includeBriefMetrics",
    ]),
  ) as ContextFlagState;
}

export function defaultContextChapterId(
  documents: DocumentSummary[],
  activeDocumentId?: string | null,
): string | null {
  if (activeDocumentId && documents.some((document) => document.id === activeDocumentId)) {
    return activeDocumentId;
  }
  return documents.find((document) => document.wordCount > 0)?.id ?? documents[0]?.id ?? null;
}

export function buildContextPackageInput(options: {
  chapterIds: string[];
  frameId: string;
  timelineId: string;
  revealLimit: string;
  flags: ContextFlagState;
}): ContextPackageInput {
  return {
    documentIds: options.chapterIds,
    selection: null,
    frameId: options.frameId || null,
    timelineId: options.timelineId || null,
    revealLimit: options.revealLimit ? Number(options.revealLimit) : null,
    includeStyleProfile: options.flags.includeStyleProfile,
    includeBriefMetrics: options.flags.includeBriefMetrics,
    includeEntities: options.flags.includeEntities,
    includeFacts: options.flags.includeFacts,
    includeRelationships: options.flags.includeRelationships,
    includeScenes: options.flags.includeScenes,
    includeEvents: options.flags.includeEvents,
    includeCharacterStates: options.flags.includeCharacterStates,
    includeKnowledgeBoundaries: options.flags.includeKnowledgeBoundaries,
    includeContinuity: options.flags.includeContinuity,
    includeMeaningRecords: options.flags.includeMeaningRecords,
    includeSignals: options.flags.includeSignals,
  };
}

export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}
