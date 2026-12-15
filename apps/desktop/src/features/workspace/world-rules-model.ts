import type {
  SocialResponseStance,
  WorldRuleCertainty,
  WorldRuleKind,
  WorldRuleScope,
} from "@writer-copilot/contracts";

export const WORLD_RULE_KINDS: WorldRuleKind[] = [
  "physical",
  "magical",
  "supernatural",
  "technological",
  "legal",
  "social",
  "cultural",
  "economic",
  "religious",
  "other",
];

export const WORLD_RULE_KIND_LABELS: Record<WorldRuleKind, string> = {
  physical: "Physical",
  magical: "Magical",
  supernatural: "Supernatural",
  technological: "Technological",
  legal: "Legal",
  social: "Social",
  cultural: "Cultural",
  economic: "Economic",
  religious: "Religious",
  other: "Other",
};

export const WORLD_RULE_SCOPES: WorldRuleScope[] = ["global", "entity", "custom"];

export const WORLD_RULE_SCOPE_LABELS: Record<WorldRuleScope, string> = {
  global: "Global",
  entity: "Entity",
  custom: "Custom",
};

export const WORLD_RULE_CERTAINTIES: WorldRuleCertainty[] = [
  "certain",
  "likely",
  "possible",
  "speculative",
  "disputed",
];

export const WORLD_RULE_CERTAINTY_LABELS: Record<WorldRuleCertainty, string> = {
  certain: "Certain",
  likely: "Likely",
  possible: "Possible",
  speculative: "Speculative",
  disputed: "Disputed",
};

export const SOCIAL_RESPONSE_STANCES: SocialResponseStance[] = [
  "supportive",
  "opposed",
  "cautious",
  "divided",
  "opportunistic",
  "neutral",
];

export const SOCIAL_RESPONSE_STANCE_LABELS: Record<SocialResponseStance, string> = {
  supportive: "Supportive",
  opposed: "Opposed",
  cautious: "Cautious",
  divided: "Divided",
  opportunistic: "Opportunistic",
  neutral: "Neutral",
};

export const SOCIAL_RESPONSE_PARENT_KINDS = ["organization", "location", "group", "institution"];
