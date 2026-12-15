import type { DialogueStatus } from "@writer-copilot/contracts";

export const DIALOGUE_STATUS_LABELS: Record<DialogueStatus, string> = {
  unattributed: "Unattributed",
  candidate: "Candidate",
  ambiguous: "Ambiguous",
  confirmed: "Confirmed",
  rejected: "Rejected",
};
