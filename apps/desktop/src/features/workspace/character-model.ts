import type { CharacterProfile, CharacterStateKind } from "@writer-copilot/contracts";

export const CHARACTER_STATE_KINDS: CharacterStateKind[] = [
  "emotional",
  "physical",
  "social",
  "goal",
  "belief",
  "other",
];

export const CHARACTER_STATE_KIND_LABELS: Record<CharacterStateKind, string> = {
  emotional: "Emotional",
  physical: "Physical",
  social: "Social",
  goal: "Goal",
  belief: "Belief",
  other: "Other",
};

export type CharacterProfileFieldKey =
  | "temperament"
  | "valuesNotes"
  | "motivations"
  | "fears"
  | "strengths"
  | "weaknesses"
  | "behaviorPatterns"
  | "speechProfile"
  | "physicalExpression"
  | "socialBehavior";

export const CHARACTER_PROFILE_FIELDS: {
  key: CharacterProfileFieldKey;
  label: string;
  placeholder: string;
}[] = [
  {
    key: "temperament",
    label: "Temperament",
    placeholder: "Defaults, disposition, and enduring tendencies.",
  },
  {
    key: "valuesNotes",
    label: "Values and worldview",
    placeholder: "Beliefs, ideals, boundaries, and assumptions.",
  },
  {
    key: "motivations",
    label: "Motivations",
    placeholder: "Goals, needs, ambitions, and competing wants.",
  },
  {
    key: "fears",
    label: "Fears",
    placeholder: "What they avoid, dread, or cannot face.",
  },
  {
    key: "strengths",
    label: "Strengths",
    placeholder: "Skills, habits, and qualities that carry them.",
  },
  {
    key: "weaknesses",
    label: "Weaknesses",
    placeholder: "Blind spots, limits, and recurring faults.",
  },
  {
    key: "behaviorPatterns",
    label: "Behavior patterns",
    placeholder: "How they respond under stress, authority, intimacy, failure, or uncertainty.",
  },
  {
    key: "speechProfile",
    label: "Speech profile",
    placeholder: "Vocabulary, cadence, formality, humor, verbal tics, and forms of address.",
  },
  {
    key: "physicalExpression",
    label: "Physical expression",
    placeholder: "Gestures, posture, movement, and habitual actions.",
  },
  {
    key: "socialBehavior",
    label: "Social behavior",
    placeholder: "How they treat different people based on relationship, status, or mood.",
  },
];

export function profileHasContent(profile: CharacterProfile): boolean {
  return Boolean(
    profile.summary ||
    CHARACTER_PROFILE_FIELDS.some((field) => profile[field.key].trim().length > 0),
  );
}
