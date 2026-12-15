import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Link2, Loader2, Pencil, Plus, Users } from "lucide-react";
import { toast } from "sonner";
import type { CharacterState, DocumentSummary, EntitySummary } from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatNumber } from "@/lib/format";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  CHARACTER_PROFILE_FIELDS,
  CHARACTER_STATE_KIND_LABELS,
  profileHasContent,
} from "@/features/workspace/character-model";
import {
  CharacterProfileDialog,
  CharacterStateDialog,
} from "@/features/workspace/character-dialogs";
import type { SourceOpenHandler } from "@/features/workspace/source-target";
import { EvidenceCard } from "@/features/workspace/evidence-card";
import { EvidenceDialog } from "@/features/workspace/entity-dialogs";
import { CharacterKnowledgeSection } from "@/features/workspace/character-knowledge-section";

function StateMeta({ state }: { state: CharacterState }) {
  const meta = [
    state.frameLabel ? `Frame · ${state.frameLabel}` : null,
    state.timelineLabel ? `Timeline · ${state.timelineLabel}` : null,
    state.eventTitle ? `Event · ${state.eventTitle}` : null,
    state.timeLabel ? `Time · ${state.timeLabel}` : null,
    state.validFrom || state.validTo
      ? `Valid · ${state.validFrom ?? "…"}${state.validTo ? ` to ${state.validTo}` : ""}`
      : null,
  ].filter((entry): entry is string => Boolean(entry));
  if (meta.length === 0) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-1.5">
      {meta.map((entry) => (
        <span
          key={entry}
          className="border border-rule px-2 py-0.5 font-mono text-micro uppercase tracking-[0.1em] text-ink-faint"
        >
          {entry}
        </span>
      ))}
    </div>
  );
}

export function CharacterProfileSection({
  entity,
  documents,
  onOpenSource,
}: {
  entity: EntitySummary;
  documents: DocumentSummary[];
  onOpenSource: SourceOpenHandler;
}) {
  const queryClient = useQueryClient();
  const supported = entity.kind === "character";
  const [profileOpen, setProfileOpen] = useState(false);
  const [stateTarget, setStateTarget] = useState<{ state?: CharacterState } | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<CharacterState | null>(null);
  const [profileEvidenceOpen, setProfileEvidenceOpen] = useState(false);
  const [stateEvidenceTarget, setStateEvidenceTarget] = useState<CharacterState | null>(null);
  const profileActionRef = useRef<HTMLButtonElement>(null);
  const addStateRef = useRef<HTMLButtonElement>(null);

  const profile = useQuery({
    queryKey: queryKeys.characterProfile(entity.id),
    queryFn: () => command("get_character_profile", { entityId: entity.id }),
    enabled: supported,
  });
  const states = useQuery({
    queryKey: queryKeys.characterStates(entity.id),
    queryFn: () => command("list_character_states", { entityId: entity.id }),
    enabled: supported,
  });

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.characterProfile(entity.id) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.characterStates(entity.id) }),
      queryClient.invalidateQueries({ queryKey: ["character-profile"] }),
      queryClient.invalidateQueries({ queryKey: ["character-states"] }),
      queryClient.invalidateQueries({ queryKey: queryKeys.entity(entity.id) }),
      queryClient.invalidateQueries({ queryKey: ["entities"] }),
    ]);
  };

  const archive = useMutation({
    mutationFn: (stateId: string) => command("archive_character_state", { stateId }),
    onSuccess: async () => {
      setArchiveTarget(null);
      await refresh();
      window.setTimeout(() => addStateRef.current?.focus(), 0);
    },
    onError: (error) => {
      toast.error("Could not archive the character state.", {
        description: errorMessage(error),
      });
    },
  });

  if (!supported) return null;

  const record = profile.data ?? null;
  const profileError = profile.isError ? errorMessage(profile.error) : null;
  const stateList = states.data ?? [];

  const removeProfileEvidence = (evidenceId: string) => {
    if (!record) return;
    void command("unlink_character_profile_evidence", {
      profileId: record.id,
      evidenceId,
    })
      .then(refresh)
      .catch((error) =>
        toast.error("Could not remove the evidence.", { description: errorMessage(error) }),
      );
  };

  const removeStateEvidence = (stateId: string, evidenceId: string) => {
    void command("unlink_character_state_evidence", { stateId, evidenceId })
      .then(refresh)
      .catch((error) =>
        toast.error("Could not remove the evidence.", { description: errorMessage(error) }),
      );
  };

  return (
    <>
      <section
        className="border-t border-rule px-6 py-5"
        aria-labelledby="character-profile-heading"
      >
        <div className="flex items-center justify-between gap-3">
          <h3
            id="character-profile-heading"
            className="eyebrow flex items-center gap-1.5 text-ink-faint"
          >
            <Users className="h-3 w-3" aria-hidden="true" />
            Character profile
          </h3>
          {record ? (
            <Button
              ref={profileActionRef}
              size="sm"
              variant="ghost"
              onClick={() => setProfileOpen(true)}
            >
              <Pencil className="h-3 w-3" aria-hidden="true" />
              Edit profile
            </Button>
          ) : (
            <Button
              ref={profileActionRef}
              size="sm"
              variant="outline"
              onClick={() => setProfileOpen(true)}
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
              Write profile
            </Button>
          )}
        </div>

        {profile.isPending ? (
          <div className="mt-4 flex items-center gap-2 text-sm text-ink-soft">
            <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
            Reading the character profile…
          </div>
        ) : profileError ? (
          <p className="mt-4 text-sm text-vermilion" role="alert">
            {profileError}
          </p>
        ) : !record ? (
          <div className="mt-4 border border-dashed border-rule px-4 py-6 text-center">
            <p className="text-sm text-ink-soft">
              No character profile yet. Record what stays true about {entity.name} across the story.
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {profileHasContent(record) ? (
              <>
                {record.summary ? (
                  <p className="font-serif text-[1.02rem] leading-snug text-ink">
                    {record.summary}
                  </p>
                ) : null}
                <dl className="grid gap-4 sm:grid-cols-2">
                  {CHARACTER_PROFILE_FIELDS.filter(
                    (field) => record[field.key].trim().length > 0,
                  ).map((field) => (
                    <div key={field.key}>
                      <dt className="eyebrow text-ink-faint">{field.label}</dt>
                      <dd className="mt-1 whitespace-pre-line text-sm leading-relaxed text-ink-soft">
                        {record[field.key]}
                      </dd>
                    </div>
                  ))}
                </dl>
              </>
            ) : (
              <p className="text-sm text-ink-soft">
                This profile is empty. Edit it to add enduring traits, behavior, or speech.
              </p>
            )}

            <div className="border-t border-rule/70 pt-3">
              <div className="flex items-center justify-between gap-2">
                <p className="eyebrow text-ink-faint">
                  Evidence · {formatNumber(record.evidence.length)}
                </p>
                <Button size="sm" variant="quiet" onClick={() => setProfileEvidenceOpen(true)}>
                  <Link2 className="h-3 w-3" aria-hidden="true" />
                  Attach
                </Button>
              </div>
              {record.evidence.length === 0 ? (
                <p className="mt-2 text-[0.7rem] text-ink-faint">
                  No source passage attached. Cite a passage for a behavior or speech pattern.
                </p>
              ) : (
                <ul className="mt-2 space-y-3">
                  {record.evidence.map((evidence) => (
                    <EvidenceCard
                      key={evidence.id}
                      evidence={evidence}
                      onRemove={() => removeProfileEvidence(evidence.id)}
                      onOpenSource={onOpenSource}
                    />
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </section>

      <section
        className="border-t border-rule px-6 py-5"
        aria-labelledby="character-states-heading"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 id="character-states-heading" className="eyebrow text-ink-faint">
              States over time
            </h3>
            <p className="mt-1 text-[0.72rem] leading-relaxed text-ink-faint">
              Temporary feelings, conditions, goals, or beliefs at a story point.
            </p>
          </div>
          <Button ref={addStateRef} size="sm" variant="outline" onClick={() => setStateTarget({})}>
            <Plus className="h-3 w-3" aria-hidden="true" />
            Add state
          </Button>
        </div>

        {states.isPending ? (
          <div className="mt-4 flex items-center gap-2 text-sm text-ink-soft">
            <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
            Reading character states…
          </div>
        ) : states.isError ? (
          <p className="mt-4 text-sm text-vermilion" role="alert">
            {errorMessage(states.error)}
          </p>
        ) : stateList.length === 0 ? (
          <p className="mt-4 border border-dashed border-rule px-4 py-6 text-center text-sm text-ink-soft">
            No temporary states yet. Add one when the story changes {entity.name}&apos;s mood,
            condition, goal, or beliefs.
          </p>
        ) : (
          <ul className="mt-4 space-y-4">
            {stateList.map((state) => (
              <li key={state.id} className="border border-rule bg-paper-raised/40 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-micro uppercase tracking-[0.12em] text-vermilion">
                      {CHARACTER_STATE_KIND_LABELS[state.kind]}
                    </p>
                    <h4 className="mt-1 font-serif text-lg leading-snug text-ink">{state.label}</h4>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setStateTarget({ state })}>
                      <Pencil className="h-3 w-3" aria-hidden="true" />
                      Edit
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setArchiveTarget(state)}>
                      <Archive className="h-3 w-3" aria-hidden="true" />
                      Archive
                    </Button>
                  </div>
                </div>
                {state.details ? (
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-soft">
                    {state.details}
                  </p>
                ) : null}
                <StateMeta state={state} />
                <div className="mt-3 border-t border-rule/70 pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="eyebrow text-ink-faint">
                      Evidence · {formatNumber(state.evidence.length)}
                    </p>
                    <Button size="sm" variant="quiet" onClick={() => setStateEvidenceTarget(state)}>
                      <Link2 className="h-3 w-3" aria-hidden="true" />
                      Attach
                    </Button>
                  </div>
                  {state.evidence.length === 0 ? (
                    <p className="mt-2 text-[0.7rem] text-ink-faint">No source passage attached.</p>
                  ) : (
                    <ul className="mt-2 space-y-3">
                      {state.evidence.map((evidence) => (
                        <EvidenceCard
                          key={evidence.id}
                          evidence={evidence}
                          onRemove={() => removeStateEvidence(state.id, evidence.id)}
                          onOpenSource={onOpenSource}
                        />
                      ))}
                    </ul>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <CharacterKnowledgeSection
        entity={entity}
        documents={documents}
        onOpenSource={onOpenSource}
      />

      {profileOpen ? (
        <CharacterProfileDialog
          key={record?.id ?? `new-${entity.id}`}
          open
          onOpenChange={setProfileOpen}
          entity={entity}
          profile={record}
          onSaved={async () => {
            await refresh();
            setProfileOpen(false);
            window.setTimeout(() => profileActionRef.current?.focus(), 0);
          }}
        />
      ) : null}

      {stateTarget ? (
        <CharacterStateDialog
          key={stateTarget.state?.id ?? "new-state"}
          open
          onOpenChange={(next) => {
            if (!next) setStateTarget(null);
          }}
          entity={entity}
          state={stateTarget.state}
          onSaved={async () => {
            await refresh();
            setStateTarget(null);
            window.setTimeout(() => addStateRef.current?.focus(), 0);
          }}
        />
      ) : null}

      {archiveTarget ? (
        <Dialog
          open
          onOpenChange={(next) => {
            if (!next) setArchiveTarget(null);
          }}
        >
          <DialogContent aria-describedby={`archive-character-state-${archiveTarget.id}`}>
            <DialogHeader>
              <p className="eyebrow text-vermilion">Archive state</p>
              <DialogTitle>Archive this character state?</DialogTitle>
              <DialogDescription id={`archive-character-state-${archiveTarget.id}`}>
                {archiveTarget.label} leaves the active list. Its evidence and history stay in the
                project record.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="mt-6">
              <Button
                variant="ghost"
                onClick={() => setArchiveTarget(null)}
                disabled={archive.isPending}
              >
                Cancel
              </Button>
              <Button onClick={() => archive.mutate(archiveTarget.id)} disabled={archive.isPending}>
                {archive.isPending ? "Archiving…" : "Archive state"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}

      {profileEvidenceOpen && record ? (
        <EvidenceDialog
          key={`profile-evidence-${record.id}`}
          open
          onOpenChange={setProfileEvidenceOpen}
          subjectLabel={`${entity.name}'s character profile`}
          documents={documents}
          onLink={(input) =>
            command("link_character_profile_evidence", {
              input: { profileId: record.id, ...input },
            })
          }
          onSaved={async () => {
            await refresh();
            setProfileEvidenceOpen(false);
          }}
        />
      ) : null}

      {stateEvidenceTarget ? (
        <EvidenceDialog
          key={`state-evidence-${stateEvidenceTarget.id}`}
          open
          onOpenChange={(next) => {
            if (!next) setStateEvidenceTarget(null);
          }}
          subjectLabel={`${entity.name}: ${stateEvidenceTarget.label}`}
          documents={documents}
          onLink={(input) =>
            command("link_character_state_evidence", {
              input: { stateId: stateEvidenceTarget.id, ...input },
            })
          }
          onSaved={async () => {
            await refresh();
            setStateEvidenceTarget(null);
          }}
        />
      ) : null}
    </>
  );
}
