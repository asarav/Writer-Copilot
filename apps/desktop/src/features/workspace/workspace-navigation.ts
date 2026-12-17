import type { StoryMapSection } from "@/features/workspace/story-map-model";

export type ProjectView =
  | "project"
  | "narrative"
  | "rules"
  | "meaning"
  | "research"
  | "visuals"
  | "reveals"
  | "style"
  | "mentions"
  | "review"
  | "continuity";

export const PROJECT_TABS: Array<{ view: ProjectView; label: string }> = [
  { view: "project", label: "Overview" },
  { view: "narrative", label: "Narrative structure" },
  { view: "rules", label: "World rules" },
  { view: "meaning", label: "Themes & tone" },
  { view: "research", label: "Research" },
  { view: "visuals", label: "Visuals" },
  { view: "reveals", label: "Reveals" },
  { view: "style", label: "Style profile" },
  { view: "mentions", label: "Mentions" },
  { view: "review", label: "Review" },
  { view: "continuity", label: "Continuity" },
];

export const NARRATIVE_SECTIONS: Array<{ value: StoryMapSection; label: string }> = [
  { value: "graph", label: "Story graph" },
  { value: "timeline", label: "Timeline" },
  { value: "structure", label: "Frames & timelines" },
  { value: "map", label: "Map" },
];

export type ReviewSection = "queue" | "signals" | "canon" | "context" | "notes";

export const REVIEW_SECTIONS: Array<{ value: ReviewSection; label: string }> = [
  { value: "queue", label: "Review queue" },
  { value: "signals", label: "Editorial signals" },
  { value: "canon", label: "Canon overview" },
  { value: "context", label: "Context preview" },
  { value: "notes", label: "Advisory notes" },
];

export type ResearchSection = "notes" | "sources";

export const RESEARCH_SECTIONS: Array<{ value: ResearchSection; label: string }> = [
  { value: "notes", label: "Notes" },
  { value: "sources", label: "Sources" },
];

export type VisualsSection = "library" | "boards";

export const VISUALS_SECTIONS: Array<{ value: VisualsSection; label: string }> = [
  { value: "library", label: "Library" },
  { value: "boards", label: "Boards" },
];
