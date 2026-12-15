import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { EntityMention } from "@writer-copilot/contracts";
import { command } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function MentionReviewDialog({
  mention,
  onClose,
  onResolved,
}: {
  mention: EntityMention;
  onClose: () => void;
  onResolved: () => void;
}) {
  const queryClient = useQueryClient();
  const [entityId, setEntityId] = useState(
    mention.confirmedEntityId ?? mention.candidates[0]?.entityId ?? "",
  );
  const [note, setNote] = useState(mention.reviewNote);
  const [confirmingReject, setConfirmingReject] = useState(false);

  const resolve = useMutation({
    mutationFn: (action: "confirm" | "reject") =>
      command("resolve_entity_mention", {
        input: {
          mentionId: mention.id,
          action,
          entityId: action === "confirm" ? entityId : null,
          note: note.trim() || null,
        },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["entity-mentions"] });
      onResolved();
    },
    onError: (error) => {
      toast.error("Could not review this mention.", { description: errorMessage(error) });
    },
  });

  const selected = mention.candidates.find((candidate) => candidate.entityId === entityId);
  const canConfirm = Boolean(selected && !selected.entityArchived);

  return (
    <Dialog open onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent
        className="flex max-h-[calc(100vh-2rem)] max-w-xl flex-col overflow-hidden"
        aria-describedby="mention-review-description"
      >
        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto pr-1">
          <DialogHeader>
            <p className="eyebrow text-vermilion">Entity mention</p>
            <DialogTitle>Review “{mention.surface}”.</DialogTitle>
            <DialogDescription id="mention-review-description">
              {mention.documentTitle}, revision {mention.revisionNumber}, block{" "}
              {mention.blockIndex + 1}. Choose one active entity or reject the mention. Rejection is
              final.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-5 border-l-2 border-rule bg-paper px-3 py-2 font-serif text-sm leading-relaxed text-ink-soft">
            {mention.excerpt}
          </div>

          <fieldset className="mt-5">
            <legend className="eyebrow text-ink-faint">Candidate</legend>
            <div className="mt-2 space-y-2">
              {mention.candidates.length === 0 ? (
                <p className="text-sm text-ink-soft">
                  No active candidate exists. Reject this mention or scan again later.
                </p>
              ) : (
                mention.candidates.map((candidate) => (
                  <label
                    key={candidate.entityId}
                    className={`flex cursor-pointer items-start gap-3 border p-3 text-sm ${
                      entityId === candidate.entityId
                        ? "border-vermilion/50 bg-vermilion/[0.04]"
                        : "border-rule bg-paper-raised"
                    } ${candidate.entityArchived ? "cursor-not-allowed opacity-55" : ""}`}
                  >
                    <input
                      type="radio"
                      name="mention-candidate"
                      value={candidate.entityId}
                      checked={entityId === candidate.entityId}
                      disabled={candidate.entityArchived}
                      onChange={() => setEntityId(candidate.entityId)}
                      className="mt-1 accent-vermilion"
                    />
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-ink">{candidate.entityName}</span>
                        <span className="font-mono text-[0.65rem] uppercase tracking-[0.1em] text-ink-faint">
                          {candidate.entityKind} · {candidate.matchKind}
                        </span>
                        {candidate.entityArchived ? (
                          <span className="font-mono text-[0.65rem] uppercase tracking-[0.1em] text-vermilion-deep">
                            archived
                          </span>
                        ) : null}
                      </span>
                      {candidate.entityDescription ? (
                        <span className="mt-1 block text-[0.72rem] leading-relaxed text-ink-soft">
                          {candidate.entityDescription}
                        </span>
                      ) : null}
                    </span>
                  </label>
                ))
              )}
            </div>
          </fieldset>

          <div className="mt-5">
            <label htmlFor="mention-review-note" className="eyebrow block text-ink-faint">
              Review note
            </label>
            <textarea
              id="mention-review-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={1000}
              rows={3}
              className="mt-2 w-full resize-y border border-rule bg-paper-raised px-3 py-2 text-sm text-ink focus-visible:outline-vermilion"
              placeholder="Why this entity, or why the mention is rejected"
            />
          </div>

          {confirmingReject ? (
            <p
              role="alert"
              className="mt-5 flex items-start gap-2 border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-[0.78rem] leading-relaxed text-vermilion-deep"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Rejection is final. The mention cannot be reviewed again.
            </p>
          ) : null}
        </div>

        <DialogFooter className="mt-4 shrink-0 border-t border-rule pt-4">
          {confirmingReject ? (
            <>
              <Button variant="ghost" onClick={() => setConfirmingReject(false)}>
                Keep mention
              </Button>
              <Button
                variant="danger"
                onClick={() => resolve.mutate("reject")}
                disabled={resolve.isPending}
              >
                {resolve.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : null}
                Reject permanently
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" onClick={onClose} disabled={resolve.isPending}>
                Cancel
              </Button>
              <Button
                variant="outline"
                onClick={() => setConfirmingReject(true)}
                disabled={resolve.isPending || mention.status === "rejected"}
              >
                Reject mention
              </Button>
              <Button
                onClick={() => resolve.mutate("confirm")}
                disabled={resolve.isPending || !canConfirm}
              >
                {resolve.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : null}
                Confirm entity
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
