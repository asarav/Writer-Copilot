import type {
  WorldTransitionBasis,
  WorldTransitionCategory,
  WorldTransitionCertainty,
  WorldTransitionDirectness,
  WorldTransitionTiming,
} from "@writer-copilot/contracts";

export const WORLD_TRANSITION_TIMINGS: WorldTransitionTiming[] = ["immediate", "delayed"];

export const WORLD_TRANSITION_TIMING_LABELS: Record<WorldTransitionTiming, string> = {
  immediate: "Immediate",
  delayed: "Delayed",
};

export const WORLD_TRANSITION_CATEGORIES: WorldTransitionCategory[] = [
  "physical",
  "environmental",
  "demographic",
  "social",
  "cultural",
  "political",
  "military",
  "economic",
  "institutional",
  "symbolicThematic",
];

export const WORLD_TRANSITION_CATEGORY_LABELS: Record<WorldTransitionCategory, string> = {
  physical: "Physical",
  environmental: "Environmental",
  demographic: "Demographic",
  social: "Social",
  cultural: "Cultural",
  political: "Political",
  military: "Military",
  economic: "Economic",
  institutional: "Institutional",
  symbolicThematic: "Symbolic or thematic",
};

export const WORLD_TRANSITION_DIRECTNESSES: WorldTransitionDirectness[] = ["direct", "indirect"];

export const WORLD_TRANSITION_DIRECTNESS_LABELS: Record<WorldTransitionDirectness, string> = {
  direct: "Direct",
  indirect: "Indirect",
};

export const WORLD_TRANSITION_BASES: WorldTransitionBasis[] = [
  "explicit",
  "deterministic",
  "hypothesis",
];

export const WORLD_TRANSITION_BASIS_LABELS: Record<WorldTransitionBasis, string> = {
  explicit: "Explicitly stated",
  deterministic: "Rule-based",
  hypothesis: "Hypothesis",
};

export const WORLD_TRANSITION_BASIS_HELP: Record<WorldTransitionBasis, string> = {
  explicit: "The story states this change directly.",
  deterministic: "This change follows from an author-defined rule or fact.",
  hypothesis: "This is an unconfirmed possibility you are tracking.",
};

export const WORLD_TRANSITION_BASIS_CLASSES: Record<WorldTransitionBasis, string> = {
  explicit: "border-vermilion/40 bg-vermilion/[0.08] text-vermilion-deep",
  deterministic: "border-rule-strong bg-paper-raised text-ink",
  hypothesis: "border-dashed border-brass bg-brass/[0.08] text-brass-deep",
};

export const WORLD_TRANSITION_CERTAINTIES: WorldTransitionCertainty[] = [
  "certain",
  "likely",
  "possible",
  "speculative",
];

export const WORLD_TRANSITION_CERTAINTY_LABELS: Record<WorldTransitionCertainty, string> = {
  certain: "Certain",
  likely: "Likely",
  possible: "Possible",
  speculative: "Speculative",
};
