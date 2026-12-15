import type { MeaningRecordKind, MeaningTargetKind } from "@writer-copilot/contracts";

export const MEANING_KINDS: MeaningRecordKind[] = [
  "theme",
  "motif",
  "thematicStatement",
  "tonalIntent",
  "emotionalBeat",
];

export const MEANING_KIND_LABELS: Record<MeaningRecordKind, string> = {
  theme: "Theme",
  motif: "Motif",
  thematicStatement: "Thematic statement",
  tonalIntent: "Tonal intent",
  emotionalBeat: "Emotional beat",
};

export const MEANING_TARGET_KINDS: MeaningTargetKind[] = ["document", "scene", "event"];

export const MEANING_TARGET_KIND_LABELS: Record<MeaningTargetKind, string> = {
  document: "Chapter",
  scene: "Scene",
  event: "Event",
};

export function formatMeaningValidity(
  validFrom: string | null,
  validTo: string | null,
): string | null {
  if (!validFrom && !validTo) return null;
  return `Valid · ${validFrom ?? "…"}${validTo ? ` to ${validTo}` : ""}`;
}
