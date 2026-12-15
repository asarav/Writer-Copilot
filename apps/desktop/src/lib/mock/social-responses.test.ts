import { beforeEach, describe, expect, it } from "vitest";
import type {
  EntitySummary,
  NarrativeEvent,
  SaveSocialResponseInput,
  SocialResponse,
} from "@writer-copilot/contracts";
import { mockInvoke } from "@/lib/mock/mock-backend";

async function context() {
  const structure = (await mockInvoke("get_narrative_structure")) as { defaultFrameId: string };
  const events = (await mockInvoke("list_events")) as NarrativeEvent[];
  const event = events.find((entry) => !entry.archivedAt)!;
  const faction = (await mockInvoke("create_entity", {
    input: { name: "Harbour Guild", kind: "organization", description: null },
  })) as EntitySummary;
  const location = (await mockInvoke("create_entity", {
    input: { name: "Quay", kind: "location", description: null },
  })) as EntitySummary;
  return { frameId: structure.defaultFrameId, event, faction, location };
}

function responseInput(
  frameId: string,
  eventId: string,
  overrides: Partial<SaveSocialResponseInput> = {},
): SaveSocialResponseInput {
  return {
    responseId: null,
    eventId,
    frameId,
    timelineId: null,
    responderEntityId: null,
    responderLabel: "Quay fishermen",
    parentEntityId: null,
    stance: "cautious",
    summary: "They wait to see whether the harbour stays open.",
    affectedPopulation: null,
    incentives: null,
    informationAccess: null,
    validFrom: null,
    validTo: null,
    certainty: "likely",
    ...overrides,
  };
}

beforeEach(async () => {
  localStorage.clear();
  await mockInvoke("open_project", {
    path: "~/Documents/Writer Copilot/The Cartographer's Daughter",
  });
});

describe("social response mock parity", () => {
  it("validates targets and enum values, resets review on edit, locks superseded rows, and lists by event or entity", async () => {
    const { frameId, event, faction, location } = await context();
    await expect(
      mockInvoke("save_social_response", {
        input: responseInput(frameId, event.id, { summary: "  " }),
      }),
    ).rejects.toThrow(/response summary/);
    await expect(
      mockInvoke("save_social_response", {
        input: responseInput(frameId, event.id, { responderLabel: " " }),
      }),
    ).rejects.toThrow(/responder label/);
    await expect(
      mockInvoke("save_social_response", {
        input: responseInput(frameId, "missing-event"),
      }),
    ).rejects.toThrow("Choose an active event.");

    const response = (await mockInvoke("save_social_response", {
      input: responseInput(frameId, event.id, {
        responderEntityId: faction.id,
        responderLabel: "Guild council",
        parentEntityId: location.id,
        stance: "divided",
        affectedPopulation: "Harbour traders",
        incentives: "Keep the quay fees low.",
        informationAccess: "They know the storm damaged the north pier.",
      }),
    })) as SocialResponse;
    expect(response.responderEntityName).toBe("Harbour Guild");
    expect(response.parentEntityName).toBe("Quay");
    expect(response.affectedPopulation).toBe("Harbour traders");

    await mockInvoke("review_social_response", {
      input: { responseId: response.id, status: "confirmed", note: "clear" },
    });
    const edited = (await mockInvoke("save_social_response", {
      input: {
        ...responseInput(frameId, event.id, {
          responderEntityId: faction.id,
          responderLabel: "Guild council",
          parentEntityId: location.id,
        }),
        responseId: response.id,
        summary: "They split over the harbour closure.",
      },
    })) as SocialResponse;
    expect(edited.reviewStatus).toBe("unreviewed");
    expect(edited.summary).toBe("They split over the harbour closure.");

    const byEvent = (await mockInvoke("list_social_responses", {
      eventId: event.id,
      entityId: null,
    })) as SocialResponse[];
    expect(byEvent.some((entry) => entry.id === response.id)).toBe(true);
    const byEntity = (await mockInvoke("list_social_responses", {
      eventId: null,
      entityId: faction.id,
    })) as SocialResponse[];
    expect(byEntity.some((entry) => entry.id === response.id)).toBe(true);
    const missing = (await mockInvoke("list_social_responses", {
      eventId: null,
      entityId: location.id,
    })) as SocialResponse[];
    expect(missing.some((entry) => entry.id === response.id)).toBe(true);

    await mockInvoke("review_social_response", {
      input: { responseId: response.id, status: "superseded", note: null },
    });
    await expect(
      mockInvoke("save_social_response", {
        input: {
          ...responseInput(frameId, event.id, {
            responderEntityId: faction.id,
            responderLabel: "Guild council",
          }),
          responseId: response.id,
        },
      }),
    ).rejects.toThrow("superseded social response");
    await mockInvoke("archive_social_response", { responseId: response.id });
    const afterArchive = (await mockInvoke("list_social_responses", {
      eventId: event.id,
      entityId: null,
    })) as SocialResponse[];
    expect(afterArchive.some((entry) => entry.id === response.id)).toBe(false);
  });

  it("links and removes evidence with duplicate protection", async () => {
    const { frameId, event, faction } = await context();
    const response = (await mockInvoke("save_social_response", {
      input: responseInput(frameId, event.id, {
        responderEntityId: faction.id,
        responderLabel: "Guild council",
      }),
    })) as SocialResponse;
    const workspace = (await mockInvoke("get_workspace")) as {
      documents: Array<{ id: string }>;
    };
    const document = workspace.documents[0]!;
    const revisions = (await mockInvoke("list_revisions", {
      documentId: document.id,
    })) as Array<{ id: string }>;
    const link = {
      responseId: response.id,
      documentId: document.id,
      revisionId: revisions[0]!.id,
      blockIndex: 0,
      charStart: null,
      charEnd: null,
    };
    const linked = (await mockInvoke("link_social_response_evidence", {
      input: link,
    })) as SocialResponse;
    expect(linked.evidence).toHaveLength(1);
    await expect(mockInvoke("link_social_response_evidence", { input: link })).rejects.toThrow(
      "already attached",
    );
    const unlinked = (await mockInvoke("unlink_social_response_evidence", {
      responseId: response.id,
      evidenceId: linked.evidence[0]!.id,
    })) as SocialResponse;
    expect(unlinked.evidence).toHaveLength(0);
    await expect(
      mockInvoke("unlink_social_response_evidence", {
        responseId: response.id,
        evidenceId: "missing",
      }),
    ).rejects.toThrow("not linked");
  });
});
