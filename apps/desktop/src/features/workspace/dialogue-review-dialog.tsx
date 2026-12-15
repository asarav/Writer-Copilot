import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, X } from "lucide-react";
import type { DialogueAttribution, EntitySummary } from "@writer-copilot/contracts";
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
import { Input } from "@/components/ui/input";
import { DialogError } from "@/features/workspace/scene-event-shared";
import { DIALOGUE_STATUS_LABELS } from "@/features/workspace/dialogue-model";

export function DialogueReviewDialog({
  attribution,
  characters,
  onOpenSource,
  onClose,
}: {
  attribution: DialogueAttribution;
  characters: EntitySummary[];
  onOpenSource: (
    documentId: string,
    blockIndex: number,
    excerpt: string,
    revisionId?: string,
    charStart?: number | null,
    charEnd?: number | null,
    surface?: string | null,
  ) => void;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const rejected = attribution.status === "rejected";
  const suggestedSpeaker =
    attribution.speakerEntityId ??
    (attribution.status !== "ambiguous" && attribution.candidates.length === 1
      ? (attribution.candidates[0]?.entityId ?? "")
      : "");
  const [speakerId, setSpeakerId] = useState(suggestedSpeaker);
  const [addresseeId, setAddresseeId] = useState(attribution.addresseeEntityId ?? "");
  const [note, setNote] = useState(attribution.reviewNote);
  const [confirmReject, setConfirmReject] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activeCharacters = characters.filter(
    (entity) => entity.kind === "character" && entity.status === "active",
  );

  const resolve = useMutation({
    mutationFn: async (action: "confirm" | "reject") =>
      command("resolve_dialogue_attribution", {
        input: {
          attributionId: attribution.id,
          action,
          speakerEntityId: action === "confirm" ? speakerId || null : null,
          addresseeEntityId: action === "confirm" ? addresseeId || null : null,
          note: note.trim() || null,
        },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["dialogue-attributions"] });
      onClose();
    },
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });

  return (
    <Dialog open onOpenChange={(next) => !next && !resolve.isPending && onClose()}>
      <DialogContent
        className="flex max-h-[calc(100vh-2rem)] flex-col overflow-hidden"
        aria-describedby="dialogue-review-description"
      >
        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto pr-1">
          <DialogHeader>
            <p className="eyebrow text-vermilion">Dialogue attribution</p>
            <DialogTitle>
              {rejected ? "Rejected attribution." : "Review this line of dialogue."}
            </DialogTitle>
            <DialogDescription id="dialogue-review-description">
              Choose the speaking character and an optional addressee. Recommendation stays local
              and never changes the manuscript. Rejection is final.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 border-l-2 border-rule-strong pl-3">
            <blockquote className="font-serif text-[0.98rem] leading-relaxed text-ink">
              {attribution.quoteText}
            </blockquote>
            <p className="mt-1 font-mono text-micro uppercase tracking-[0.1em] text-ink">
              {attribution.documentTitle} · revision {attribution.revisionNumber} ·{" "}
              {attribution.blockId}
            </p>
          </div>
          <p className="mt-3 border-l-2 border-brass bg-brass/[0.05] px-3 py-2 text-xs leading-relaxed text-ink">
            {attribution.explanation}
          </p>
          {attribution.candidates.length > 0 ? (
            <p className="mt-2 font-mono text-micro uppercase tracking-[0.1em] text-ink">
              Matches: {attribution.candidates.map((candidate) => candidate.entityName).join(", ")}
            </p>
          ) : null}

          <div className="mt-4 space-y-3">
            {attribution.candidates.length > 0 ? (
              <fieldset>
                <legend className="eyebrow text-ink">Speaker</legend>
                <div className="mt-1 space-y-1">
                  {attribution.candidates.map((candidate) => (
                    <label
                      key={candidate.entityId}
                      className="flex cursor-pointer items-start gap-2 border border-rule bg-paper-raised px-2 py-1.5 text-sm text-ink"
                    >
                      <input
                        type="radio"
                        name="dialogue-speaker"
                        value={candidate.entityId}
                        checked={speakerId === candidate.entityId}
                        onChange={() => {
                          setSpeakerId(candidate.entityId);
                          setError(null);
                        }}
                        disabled={rejected || resolve.isPending || candidate.entityArchived}
                        className="mt-0.5 accent-vermilion"
                      />
                      <span className="min-w-0">
                        <span className="block leading-tight">{candidate.entityName}</span>
                        <span className="block font-mono text-micro uppercase tracking-[0.1em] text-ink">
                          {candidate.matchKind === "name" ? "Name match" : "Alias match"}
                          {candidate.entityArchived ? " · archived" : ""}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : null}
            <div>
              <label htmlFor="dialogue-speaker-select" className="eyebrow block text-ink">
                {attribution.candidates.length > 0
                  ? "Or choose another active character"
                  : "Speaker"}
              </label>
              <select
                id="dialogue-speaker-select"
                value={
                  attribution.candidates.some((candidate) => candidate.entityId === speakerId)
                    ? ""
                    : speakerId
                }
                onChange={(input) => {
                  setSpeakerId(input.target.value);
                  setError(null);
                }}
                disabled={rejected || resolve.isPending}
                className="mt-1 h-9 w-full border border-rule bg-paper-raised px-2 text-sm text-ink disabled:opacity-60"
              >
                <option value="">
                  {attribution.candidates.length > 0
                    ? "Keep the candidate choice"
                    : "Choose a character"}
                </option>
                {activeCharacters.map((entity) => (
                  <option key={entity.id} value={entity.id}>
                    {entity.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="dialogue-addressee" className="eyebrow block text-ink">
                Addressee <span className="normal-case">(optional)</span>
              </label>
              <select
                id="dialogue-addressee"
                value={addresseeId}
                onChange={(input) => {
                  setAddresseeId(input.target.value);
                  setError(null);
                }}
                disabled={rejected || resolve.isPending}
                className="mt-1 h-9 w-full border border-rule bg-paper-raised px-2 text-sm text-ink disabled:opacity-60"
              >
                <option value="">No addressee</option>
                {activeCharacters.map((entity) => (
                  <option key={entity.id} value={entity.id}>
                    {entity.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="dialogue-note" className="eyebrow block text-ink">
                Review note <span className="normal-case">(optional)</span>
              </label>
              <Input
                id="dialogue-note"
                value={note}
                onChange={(input) => setNote(input.target.value)}
                maxLength={1000}
                disabled={rejected || resolve.isPending}
                className="mt-1"
              />
            </div>
          </div>

          {rejected ? (
            <p className="mt-3 text-meta text-ink">
              Reviewed {DIALOGUE_STATUS_LABELS.rejected.toLowerCase()}. This decision is terminal.
            </p>
          ) : attribution.status === "confirmed" ? (
            <p className="mt-3 text-meta text-ink">
              Confirmed. Choose another speaker or addressee to correct this attribution.
            </p>
          ) : null}
          {attribution.candidates.some((candidate) => candidate.entityArchived) ? (
            <p className="mt-2 border-l-2 border-brass bg-brass/[0.05] px-3 py-2 text-xs leading-relaxed text-ink">
              One match is archived. Archived characters cannot be chosen as speaker or addressee.
            </p>
          ) : null}
          {error ? (
            <div className="mt-3">
              <DialogError>{error}</DialogError>
            </div>
          ) : null}
        </div>

        <DialogFooter className="mt-4 shrink-0 border-t border-rule pt-4">
          <Button
            variant="ghost"
            onClick={() =>
              onOpenSource(
                attribution.documentId,
                attribution.blockIndex,
                attribution.excerpt,
                attribution.revisionId,
                attribution.quoteCharStart,
                attribution.quoteCharEnd,
                attribution.quoteText,
              )
            }
            disabled={resolve.isPending}
          >
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
            Open source
          </Button>
          <span className="flex-1" />
          {rejected ? (
            <Button variant="ghost" onClick={onClose}>
              Close
            </Button>
          ) : confirmReject ? (
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-meta text-vermilion-deep">Reject permanently?</span>
              <Button
                variant="ghost"
                onClick={() => setConfirmReject(false)}
                disabled={resolve.isPending}
              >
                Keep
              </Button>
              <Button
                onClick={() => resolve.mutate("reject")}
                disabled={resolve.isPending}
                className="bg-vermilion text-paper hover:bg-vermilion-deep"
              >
                {resolve.isPending ? "Rejecting…" : "Reject permanently"}
              </Button>
            </div>
          ) : (
            <>
              <Button
                variant="ghost"
                onClick={() => setConfirmReject(true)}
                disabled={resolve.isPending}
              >
                <X className="h-3 w-3" aria-hidden="true" />
                Reject
              </Button>
              <Button
                onClick={() => resolve.mutate("confirm")}
                disabled={resolve.isPending || !speakerId}
              >
                {resolve.isPending
                  ? "Saving…"
                  : attribution.status === "confirmed"
                    ? "Update review"
                    : "Confirm speaker"}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
