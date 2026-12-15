import type {
  CharacterKnowledgeAccuracy,
  CharacterKnowledgeStance,
  ReaderReveal,
} from "@writer-copilot/contracts";

export const KNOWLEDGE_STANCES: CharacterKnowledgeStance[] = [
  "knows",
  "believes",
  "suspects",
  "misunderstands",
  "conceals",
];

export const KNOWLEDGE_STANCE_LABELS: Record<CharacterKnowledgeStance, string> = {
  knows: "Knows",
  believes: "Believes",
  suspects: "Suspects",
  misunderstands: "Misunderstands",
  conceals: "Conceals",
};

export const KNOWLEDGE_ACCURACIES: CharacterKnowledgeAccuracy[] = [
  "accurate",
  "inaccurate",
  "unknown",
];

export const KNOWLEDGE_ACCURACY_LABELS: Record<CharacterKnowledgeAccuracy, string> = {
  accurate: "Accurate",
  inaccurate: "Inaccurate",
  unknown: "Unknown accuracy",
};

export function revealIsCurrent(
  reveal: Pick<ReaderReveal, "status" | "isCurrentRevision">,
): boolean {
  return reveal.status === "current" && reveal.isCurrentRevision;
}
