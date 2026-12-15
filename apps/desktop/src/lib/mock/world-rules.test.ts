import { beforeEach, describe, expect, it } from "vitest";
import type {
  EntitySummary,
  NarrativeEvent,
  SaveWorldRuleInput,
  WorldRule,
  WorldRuleSuggestion,
} from "@writer-copilot/contracts";
import { mockInvoke } from "@/lib/mock/mock-backend";

async function context() {
  const structure = (await mockInvoke("get_narrative_structure")) as { defaultFrameId: string };
  const events = (await mockInvoke("list_events")) as NarrativeEvent[];
  const event = events.find((entry) => !entry.archivedAt)!;
  const location = (await mockInvoke("create_entity", {
    input: { name: "Tide Gate", kind: "location", description: null },
  })) as EntitySummary;
  return { frameId: structure.defaultFrameId, event, location };
}

function ruleInput(
  frameId: string,
  overrides: Partial<SaveWorldRuleInput> = {},
): SaveWorldRuleInput {
  return {
    ruleId: null,
    title: "Tide law",
    statement: "No boat enters the gate after dusk.",
    kind: "legal",
    scope: "global",
    scopeEntityId: null,
    scopeCustomText: null,
    frameId,
    timelineId: null,
    certainty: "certain",
    validFrom: null,
    validTo: null,
    ...overrides,
  };
}

beforeEach(async () => {
  localStorage.clear();
  await mockInvoke("open_project", {
    path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
  });
});

describe("world rule mock parity", () => {
  it("validates scope combinations and targets, resets review on edit and child changes, and locks superseded rules", async () => {
    const { frameId, event, location } = await context();
    await expect(
      mockInvoke("save_world_rule", { input: ruleInput(frameId, { scope: "entity" }) }),
    ).rejects.toThrow("Choose an entity for an entity-scoped rule.");
    await expect(
      mockInvoke("save_world_rule", { input: ruleInput(frameId, { scope: "custom" }) }),
    ).rejects.toThrow("Enter custom scope text for a custom rule.");
    await expect(
      mockInvoke("save_world_rule", {
        input: ruleInput(frameId, { scope: "global", scopeEntityId: location.id }),
      }),
    ).rejects.toThrow("A global rule has no scope entity or custom scope text.");
    await expect(
      mockInvoke("save_world_rule", { input: ruleInput(frameId, { title: " " }) }),
    ).rejects.toThrow(/rule title/);
    await expect(
      mockInvoke("save_world_rule", {
        input: ruleInput(frameId, { frameId: "missing-frame" }),
      }),
    ).rejects.toThrow("Choose an active narrative frame.");

    const scoped = (await mockInvoke("save_world_rule", {
      input: ruleInput(frameId, {
        title: "Guild custom",
        scope: "custom",
        scopeCustomText: "inside the harbour walls",
      }),
    })) as WorldRule;
    expect(scoped.scopeCustomText).toBe("inside the harbour walls");
    const entityRule = (await mockInvoke("save_world_rule", {
      input: ruleInput(frameId, {
        title: "Entity rule",
        scope: "entity",
        scopeEntityId: location.id,
      }),
    })) as WorldRule;
    expect(entityRule.scopeEntityName).toBe("Tide Gate");
    await mockInvoke("review_world_rule", {
      input: { ruleId: entityRule.id, status: "confirmed", note: "checked" },
    });
    const withException = (await mockInvoke("save_world_rule_exception", {
      input: {
        exceptionId: null,
        ruleId: entityRule.id,
        description: "Smugglers may pass.",
        scopeEntityId: location.id,
        eventId: event.id,
        validFrom: null,
        validTo: null,
      },
    })) as WorldRule;
    expect(withException.reviewStatus).toBe("unreviewed");
    expect(withException.exceptions).toHaveLength(1);
    const confirmedAgain = (await mockInvoke("review_world_rule", {
      input: { ruleId: entityRule.id, status: "confirmed", note: null },
    })) as WorldRule;
    const withInterpretation = (await mockInvoke("save_world_rule_interpretation", {
      input: {
        interpretationId: null,
        ruleId: entityRule.id,
        label: "Wartime reading",
        interpretation: "Only during declared war.",
        sourceEntityId: null,
        certainty: "possible",
      },
    })) as WorldRule;
    expect(confirmedAgain.reviewStatus).toBe("confirmed");
    expect(withInterpretation.reviewStatus).toBe("unreviewed");
    expect(withInterpretation.interpretations).toHaveLength(1);

    const archivedChild = (await mockInvoke("archive_world_rule_interpretation", {
      interpretationId: withInterpretation.interpretations[0]!.id,
    })) as WorldRule;
    expect(archivedChild.interpretations).toHaveLength(0);
    await mockInvoke("review_world_rule", {
      input: { ruleId: entityRule.id, status: "superseded", note: null },
    });
    await expect(
      mockInvoke("save_world_rule", {
        input: ruleInput(frameId, { ruleId: entityRule.id, title: "Changed" }),
      }),
    ).rejects.toThrow("superseded world rule");
    await expect(
      mockInvoke("save_world_rule_exception", {
        input: {
          exceptionId: withException.exceptions[0]!.id,
          ruleId: entityRule.id,
          description: "Changed",
          scopeEntityId: null,
          eventId: null,
          validFrom: null,
          validTo: null,
        },
      }),
    ).rejects.toThrow("superseded world rule");
  });

  it("links and removes evidence and returns advisory suggestions without mutating records", async () => {
    const { event, location } = await context();
    const frameId = (
      (await mockInvoke("create_narrative_frame", {
        input: {
          parentId: null,
          label: `Rule frame ${Date.now()}`,
          kind: "objective",
          description: null,
        },
      })) as { id: string }
    ).id;
    const transition = (await mockInvoke("save_world_transition", {
      input: {
        transitionId: null,
        affectedEntityId: location.id,
        eventId: event.id,
        frameId,
        timelineId: null,
        priorState: "Gate open",
        newState: "Gate closed",
        timing: "immediate",
        consequenceCategory: "institutional",
        directness: "direct",
        basis: "deterministic",
        certainty: "certain",
        validFrom: null,
        validTo: null,
      },
    })) as { id: string };
    const noRule = (await mockInvoke("list_world_rule_suggestions", {
      entityId: location.id,
      eventId: null,
    })) as WorldRuleSuggestion[];
    expect(noRule).toEqual([
      expect.objectContaining({
        transitionId: transition.id,
        kind: "no_matching_rule",
        ruleId: null,
      }),
    ]);
    const rule = (await mockInvoke("save_world_rule", {
      input: ruleInput(frameId),
    })) as WorldRule;
    const matched = (await mockInvoke("list_world_rule_suggestions", {
      entityId: location.id,
      eventId: null,
    })) as WorldRuleSuggestion[];
    expect(matched).toEqual([]);
    const before = JSON.stringify(rule);
    const suggestions = (await mockInvoke("list_world_rule_suggestions", {
      entityId: location.id,
      eventId: null,
    })) as WorldRuleSuggestion[];
    expect(JSON.stringify(rule)).toBe(before);
    expect(suggestions).toEqual([]);

    await mockInvoke("save_world_rule_exception", {
      input: {
        exceptionId: null,
        ruleId: rule.id,
        description: "Storm emergency.",
        scopeEntityId: location.id,
        eventId: event.id,
        validFrom: null,
        validTo: null,
      },
    });
    const exception = (await mockInvoke("list_world_rule_suggestions", {
      entityId: location.id,
      eventId: null,
    })) as WorldRuleSuggestion[];
    expect(exception[0]).toEqual(
      expect.objectContaining({
        transitionId: transition.id,
        kind: "possible_exception",
        ruleId: rule.id,
        ruleTitle: "Tide law",
      }),
    );
    expect(exception[0]!.message).toContain("Possible exception");
    const transitionsAfter = (await mockInvoke("list_world_transitions", {
      entityId: location.id,
      eventId: null,
    })) as unknown[];
    expect(transitionsAfter).toHaveLength(1);

    const workspace = (await mockInvoke("get_workspace")) as {
      documents: Array<{ id: string }>;
    };
    const document = workspace.documents[0]!;
    const revision = (await mockInvoke("list_revisions", {
      documentId: document.id,
    })) as Array<{ id: string }>;
    const link = {
      documentId: document.id,
      revisionId: revision[0]!.id,
      blockIndex: 0,
      charStart: null,
      charEnd: null,
    };
    const withEvidence = (await mockInvoke("link_world_rule_evidence", {
      input: { ruleId: rule.id, ...link },
    })) as WorldRule;
    expect(withEvidence.evidence).toHaveLength(1);
    await expect(
      mockInvoke("link_world_rule_evidence", { input: { ruleId: rule.id, ...link } }),
    ).rejects.toThrow("already attached");
    const unlinked = (await mockInvoke("unlink_world_rule_evidence", {
      ruleId: rule.id,
      evidenceId: withEvidence.evidence[0]!.id,
    })) as WorldRule;
    expect(unlinked.evidence).toHaveLength(0);
    expect(withEvidence.evidence).toHaveLength(1);
  });

  it("archives rules and locks archived child mutations", async () => {
    const { frameId, location } = await context();
    const rule = (await mockInvoke("save_world_rule", {
      input: ruleInput(frameId, { scope: "entity", scopeEntityId: location.id }),
    })) as WorldRule;
    await mockInvoke("archive_world_rule", { ruleId: rule.id });
    const activeRules = (await mockInvoke("list_world_rules")) as WorldRule[];
    expect(activeRules.some((entry) => entry.id === rule.id)).toBe(false);
    await expect(
      mockInvoke("review_world_rule", {
        input: { ruleId: rule.id, status: "confirmed", note: null },
      }),
    ).rejects.toThrow("archived world rule");
  });
});
