import type {
  EntityKind,
  FactFrame,
  FactReviewStatus,
  FactValueType,
  RelationshipDirection,
  RelationshipReviewStatus,
  WorldProfileKind,
} from "@writer-copilot/contracts";

export const KIND_LABELS: Record<EntityKind, string> = {
  character: "Character",
  location: "Location",
  organization: "Organization",
  object: "Object",
  creature: "Creature",
  concept: "Concept",
  event: "Event",
  group: "Group",
  institution: "Institution",
  other: "Other",
};

export const FRAME_LABELS: Record<FactFrame, string> = {
  objective: "Objective",
  narrator: "Narrator",
  character: "Character account",
  legend: "Legend",
  dream: "Dream",
  vision: "Vision",
  hypothetical: "Hypothetical",
  forged: "Forged",
  embedded: "Embedded story",
  readerInference: "Reader inference",
  unresolved: "Unresolved",
};

export const REVIEW_LABELS: Record<FactReviewStatus, string> = {
  unreviewed: "Unreviewed",
  confirmed: "Confirmed",
  rejected: "Rejected",
  deferred: "Deferred",
  superseded: "Superseded",
};

export const VALUE_LABELS: Record<FactValueType, string> = {
  entity: "Another entity",
  text: "Text",
  number: "Number",
  boolean: "True or false",
  date: "Date",
};

export const RELATIONSHIP_DIRECTION_LABELS: Record<RelationshipDirection, string> = {
  directed: "Directed",
  symmetric: "Mutual",
};

export const RELATIONSHIP_REVIEW_LABELS: Record<RelationshipReviewStatus, string> = {
  unreviewed: "Unreviewed",
  confirmed: "Confirmed",
  rejected: "Rejected",
  deferred: "Deferred",
  superseded: "Superseded",
};

export const PROFILE_KIND_LABELS: Record<WorldProfileKind, string> = {
  location: "Location record",
  organization: "Organization record",
};

export const ENTITY_KINDS = Object.keys(KIND_LABELS) as EntityKind[];
export const FACT_FRAMES = Object.keys(FRAME_LABELS) as FactFrame[];
export const VALUE_TYPES = Object.keys(VALUE_LABELS) as FactValueType[];
