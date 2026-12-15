import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import type {
  DocumentSummary,
  EntitySummary,
  FactReviewStatus,
  NarrativeEvent,
  SocialResponse,
} from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { Button } from "@/components/ui/button";
import { EvidenceDialog } from "@/features/workspace/entity-dialogs";
import { SOCIAL_RESPONSE_PARENT_KINDS } from "@/features/workspace/world-rules-model";
import { SocialResponseCard } from "@/features/workspace/social-response-card";
import {
  ConfirmDialogWithFocus,
  SocialResponseDialog,
} from "@/features/workspace/social-response-dialog";
import type { SourceOpenHandler } from "@/features/workspace/source-target";

export function SocialResponsesSection({
  mode,
  event,
  entity,
  documents,
  onOpenSource,
}: {
  mode: "event" | "entity";
  event?: NarrativeEvent;
  entity?: EntitySummary;
  documents: DocumentSummary[];
  onOpenSource: SourceOpenHandler;
}) {
  if (mode === "entity" && (!entity || !SOCIAL_RESPONSE_PARENT_KINDS.includes(entity.kind))) {
    return null;
  }
  return (
    <SocialResponsesInner
      mode={mode}
      event={event}
      entity={entity}
      documents={documents}
      onOpenSource={onOpenSource}
    />
  );
}

function SocialResponsesInner({
  mode,
  event,
  entity,
  documents,
  onOpenSource,
}: {
  mode: "event" | "entity";
  event?: NarrativeEvent;
  entity?: EntitySummary;
  documents: DocumentSummary[];
  onOpenSource: SourceOpenHandler;
}) {
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<{ response?: SocialResponse } | null>(null);
  const [evidenceTarget, setEvidenceTarget] = useState<SocialResponse | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<SocialResponse | null>(null);
  const [supersedeTarget, setSupersedeTarget] = useState<SocialResponse | null>(null);
  const [pendingFocusId, setPendingFocusId] = useState<string | null>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const cardRefs = useRef<Record<string, HTMLLIElement | null>>({});
  const editRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const eventId = mode === "event" ? (event?.id ?? null) : null;
  const entityId = mode === "entity" ? (entity?.id ?? null) : null;
  const locked =
    mode === "event"
      ? Boolean(event?.archivedAt || event?.reviewStatus === "superseded")
      : entity?.status !== "active";

  const query = useQuery({
    queryKey: queryKeys.socialResponses(eventId, entityId),
    queryFn: () => command("list_social_responses", { eventId, entityId }),
    staleTime: 0,
  });
  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["social-responses"] });
  };
  const focusTrigger = (response?: SocialResponse) => {
    window.setTimeout(() => {
      if (response) editRefs.current[response.id]?.focus();
      else addRef.current?.focus();
    }, 0);
  };
  const review = useMutation({
    mutationFn: ({ responseId, status }: { responseId: string; status: FactReviewStatus }) =>
      command("review_social_response", { input: { responseId, status, note: null } }),
    onSuccess: async (_data, variables) => {
      await refresh();
      window.setTimeout(
        () => cardRefs.current[variables.responseId]?.focus({ preventScroll: true }),
        0,
      );
    },
    onError: (error) =>
      toast.error("Could not review the social response.", { description: errorMessage(error) }),
  });
  const archive = useMutation({
    mutationFn: (responseId: string) => command("archive_social_response", { responseId }),
    onSuccess: async () => {
      await refresh();
      setArchiveTarget(null);
      window.setTimeout(() => addRef.current?.focus(), 0);
    },
    onError: (error) =>
      toast.error("Could not archive the social response.", { description: errorMessage(error) }),
  });

  useEffect(() => {
    if (!pendingFocusId || !cardRefs.current[pendingFocusId]) return;
    const timer = window.setTimeout(() => {
      const node = cardRefs.current[pendingFocusId];
      if (!node) return;
      node.scrollIntoView?.({ block: "center" });
      node.focus({ preventScroll: true });
      setPendingFocusId(null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [query.data, pendingFocusId]);

  const responses = query.data ?? [];
  const headingId =
    mode === "event" ? "social-responses-heading" : "entity-social-responses-heading";
  const helper =
    mode === "event"
      ? "Record how people, factions, and institutions respond to this event. Entries are authored and reviewed one by one; nothing is simulated or changed automatically."
      : "Responses where this organization, location, group, or institution is the responder or the wider body it belongs to.";

  return (
    <section
      className={
        mode === "event" ? "mt-5 border-t border-rule/70 pt-4" : "border-t border-rule px-6 py-5"
      }
      aria-labelledby={headingId}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3
            id={headingId}
            className={mode === "event" ? "eyebrow text-ink" : "eyebrow text-ink-faint"}
          >
            Social responses
          </h3>
          <p className="mt-1 text-[0.72rem] leading-relaxed text-ink-faint">{helper}</p>
          {locked ? (
            <p className="mt-2 text-meta leading-relaxed text-ink-faint">
              This record is archived or locked. Its social responses stay readable but cannot be
              changed.
            </p>
          ) : null}
        </div>
        {!locked ? (
          <Button ref={addRef} size="sm" variant="outline" onClick={() => setDialog({})}>
            <Plus className="h-3 w-3" aria-hidden="true" />
            Add response
          </Button>
        ) : null}
      </div>

      {query.isPending ? (
        <div className="mt-4 flex items-center gap-2 text-sm text-ink-soft">
          <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
          Reading social responses…
        </div>
      ) : query.isError ? (
        <p className="mt-4 text-sm text-vermilion" role="alert">
          {errorMessage(query.error)}
        </p>
      ) : responses.length === 0 ? (
        <p className="mt-4 border border-dashed border-rule px-4 py-6 text-center text-sm text-ink-soft">
          {mode === "event"
            ? "No social responses yet. Record how a person, faction, or institution responds to this event."
            : "No social responses recorded yet."}
        </p>
      ) : (
        <ul className="mt-4 space-y-4">
          {responses.map((response) => (
            <SocialResponseCard
              key={response.id}
              response={response}
              mode={mode}
              locked={locked}
              cardRef={(node) => {
                cardRefs.current[response.id] = node;
              }}
              editRef={(node) => {
                editRefs.current[response.id] = node;
              }}
              reviewPending={review.isPending}
              onEdit={() => setDialog({ response })}
              onReview={(status) => review.mutate({ responseId: response.id, status })}
              onSupersede={() => setSupersedeTarget(response)}
              onArchive={() => setArchiveTarget(response)}
              onAttach={() => setEvidenceTarget(response)}
              onRemoveEvidence={(evidenceId) => {
                void command("unlink_social_response_evidence", {
                  responseId: response.id,
                  evidenceId,
                })
                  .then(refresh)
                  .catch((error) =>
                    toast.error("Could not remove the evidence.", {
                      description: errorMessage(error),
                    }),
                  );
              }}
              onOpenSource={onOpenSource}
            />
          ))}
        </ul>
      )}

      {dialog ? (
        <SocialResponseDialog
          key={dialog.response?.id ?? `new-response-${eventId ?? entityId}`}
          mode={mode}
          event={mode === "event" ? event : undefined}
          entity={mode === "entity" ? entity : undefined}
          response={dialog.response}
          onClose={() => {
            const previous = dialog.response;
            setDialog(null);
            focusTrigger(previous);
          }}
          onSaved={async (saved) => {
            await refresh();
            setDialog(null);
            setPendingFocusId(saved.id);
          }}
        />
      ) : null}
      {evidenceTarget ? (
        <EvidenceDialog
          key={`response-evidence-${evidenceTarget.id}`}
          open
          onOpenChange={(next) => {
            if (!next) {
              const previous = evidenceTarget;
              setEvidenceTarget(null);
              focusTrigger(previous);
            }
          }}
          subjectLabel="social response"
          documents={documents}
          onLink={(input) =>
            command("link_social_response_evidence", {
              input: { responseId: evidenceTarget.id, ...input },
            })
          }
          onSaved={async () => {
            const previous = evidenceTarget;
            await refresh();
            setEvidenceTarget(null);
            focusTrigger(previous);
          }}
        />
      ) : null}

      <ConfirmDialogWithFocus
        open={Boolean(archiveTarget)}
        onOpenChange={(next) => {
          if (!next) {
            const previous = archiveTarget;
            setArchiveTarget(null);
            focusTrigger(previous ?? undefined);
          }
        }}
        title="Archive this social response?"
        description="The response leaves the active list and its evidence stays attached until the response is archived."
        actionLabel="Archive response"
        busy={archive.isPending}
        onConfirm={() => archiveTarget && archive.mutate(archiveTarget.id)}
      />
      <ConfirmDialogWithFocus
        open={Boolean(supersedeTarget)}
        onOpenChange={(next) => {
          if (!next) {
            const previous = supersedeTarget;
            setSupersedeTarget(null);
            focusTrigger(previous ?? undefined);
          }
        }}
        title="Supersede this social response?"
        description="Superseded responses are kept as history and cannot be edited, reviewed, or given new evidence."
        actionLabel="Supersede response"
        busy={review.isPending}
        onConfirm={() => {
          if (!supersedeTarget) return;
          review.mutate(
            { responseId: supersedeTarget.id, status: "superseded" },
            { onSuccess: () => setSupersedeTarget(null) },
          );
        }}
      />
    </section>
  );
}
