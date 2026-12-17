import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, Copy, ExternalLink, Loader2, RotateCcw, X } from "lucide-react";
import type {
  AdvisoryNote,
  AdvisoryNoteAnchor,
  AdvisoryNoteStatus,
  LocalAssistantTemplateId,
} from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import type { SourceOpenHandler } from "@/features/workspace/source-target";

const TEMPLATE_LABELS: Record<LocalAssistantTemplateId, string> = {
  summarize_scope: "Summarize scope",
  find_contradictions: "Find possible contradictions",
  revision_questions: "Suggest revision questions",
  explain_signals: "Explain editorial signals",
  check_prose_style: "Check prose and style",
  explore_creative_angles: "Explore creative angles",
  suggest_story_directions: "Suggest story directions",
};

const STATUS_LABELS: Record<AdvisoryNoteStatus, string> = {
  open: "Open",
  intentional: "Intentional",
  dismissed: "Dismissed",
};

const RECORD_KIND_LABELS: Record<string, string> = {
  entity: "Entity",
  fact: "Fact",
  relationship: "Relationship",
  scene: "Scene",
  event: "Event",
  character_profile: "Character profile",
  character_state: "Character state",
  character_knowledge: "Character knowledge",
  reader_reveal: "Reader reveal",
  continuity_finding: "Continuity finding",
  meaning_record: "Meaning record",
  editorial_signal: "Editorial signal",
};

function recordKindLabel(kind: string | null): string {
  if (!kind) return "Record";
  return RECORD_KIND_LABELS[kind] ?? kind.replaceAll("_", " ");
}

function anchorLabel(anchor: AdvisoryNoteAnchor): string {
  if (anchor.kind === "manuscript") {
    const title = anchor.documentTitle ?? "Chapter";
    const block = anchor.blockIndex != null ? `block ${anchor.blockIndex + 1}` : "passage";
    const revision = anchor.revisionNumber != null ? ` · revision ${anchor.revisionNumber}` : "";
    return `${title} · ${block}${revision}`;
  }
  return `${recordKindLabel(anchor.recordKind)} · ${anchor.recordLabel ?? "Record"}`;
}

function noteText(note: AdvisoryNote): string {
  const lines = [note.title];
  if (note.dimension?.trim()) lines.push(`Dimension: ${note.dimension}`);
  lines.push(`Observation: ${note.observation}`);
  if (note.suggestion.trim()) lines.push(`Suggestion: ${note.suggestion}`);
  if (note.alternatives?.trim()) lines.push(`Alternatives: ${note.alternatives}`);
  if (note.uncertainty?.trim()) lines.push(`Uncertainty: ${note.uncertainty}`);
  if (note.anchors.length) {
    lines.push(
      `Sources: ${note.anchors
        .map((anchor) =>
          anchor.kind === "manuscript" ? anchorLabel(anchor) : (anchor.recordLabel ?? "Record"),
        )
        .join("; ")}`,
    );
  }
  return lines.join("\n");
}

export function AdvisoryNotesSection({
  projectId,
  onOpenSource,
  onOpenContextPreview,
  onOpenRecord,
}: {
  projectId: string;
  onOpenSource: SourceOpenHandler;
  onOpenContextPreview: () => void;
  onOpenRecord?: (anchor: AdvisoryNoteAnchor) => void;
}) {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<AdvisoryNoteStatus>("open");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState<string | null>(null);

  const notes = useQuery({
    queryKey: queryKeys.advisoryNotes(projectId),
    queryFn: () => command("list_advisory_notes"),
    staleTime: 0,
  });

  const allNotes = notes.data?.notes ?? [];
  const counts: Record<AdvisoryNoteStatus, number> = {
    open: allNotes.filter((note) => note.status === "open").length,
    intentional: allNotes.filter((note) => note.status === "intentional").length,
    dismissed: allNotes.filter((note) => note.status === "dismissed").length,
  };
  const visible = allNotes.filter((note) => note.status === filter);

  const decide = async (note: AdvisoryNote, status: AdvisoryNoteStatus) => {
    setBusyId(note.id);
    setError(null);
    try {
      await command("set_advisory_note_status", {
        input: { noteId: note.id, status },
      });
      setNotice(
        status === "open"
          ? "Note reopened."
          : status === "intentional"
            ? "Note marked intentional."
            : "Note dismissed.",
      );
      await queryClient.invalidateQueries({ queryKey: queryKeys.advisoryNotes(projectId) });
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusyId(null);
    }
  };

  const copyNote = async (note: AdvisoryNote) => {
    setError(null);
    try {
      await navigator.clipboard.writeText(noteText(note));
      setNotice("Note copied. Paste it into your draft if you want to use it.");
    } catch {
      setError("Could not copy the note to the clipboard.");
    }
  };

  return (
    <section aria-labelledby="advisory-notes-heading" className="max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="advisory-notes-heading" className="font-serif text-xl text-ink">
          Advisory notes
        </h3>
        <div role="group" aria-label="Filter advisory notes" className="flex flex-wrap gap-1.5">
          {(["open", "intentional", "dismissed"] as AdvisoryNoteStatus[]).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={cn(
                "border px-2.5 py-1 text-[0.72rem] transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion",
                filter === value
                  ? "border-ink bg-ink text-paper"
                  : "border-rule bg-paper-raised text-ink hover:border-ink",
              )}
            >
              {STATUS_LABELS[value]} ({counts[value]})
            </button>
          ))}
        </div>
      </div>
      <p className="mt-1 max-w-3xl text-[0.76rem] leading-relaxed text-ink-soft">
        Cited suggestions from local drafts. Each note points to its source. Nothing changes until
        you edit the manuscript yourself.
      </p>

      <p role="status" aria-live="polite" className="sr-only">
        {notice}
      </p>
      {notice ? (
        <p className="mt-2 text-[0.72rem] leading-relaxed text-ink-soft">{notice}</p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-2 text-[0.76rem] leading-relaxed text-vermilion-deep">
          {error}
        </p>
      ) : null}

      {notes.isPending ? (
        <p role="status" className="mt-4 flex items-center gap-2 text-[0.78rem] text-ink-soft">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          Loading advisory notes…
        </p>
      ) : notes.isError ? (
        <div className="mt-4 border border-rule bg-paper-raised/60 p-3">
          <p role="alert" className="text-[0.76rem] leading-relaxed text-vermilion-deep">
            {errorMessage(notes.error)}
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="mt-2"
            onClick={() => void notes.refetch()}
          >
            Try again
          </Button>
        </div>
      ) : allNotes.length === 0 ? (
        <div className="mt-4 border border-rule bg-paper-raised/60 p-4">
          <p className="font-serif text-base text-ink">No cited notes yet.</p>
          <p className="mt-1 text-[0.76rem] leading-relaxed text-ink-soft">
            Run a local draft from Context preview. Notes appear here only when the draft cites
            sources in the selected scope. You decide what to do with each note.
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="mt-3"
            onClick={onOpenContextPreview}
          >
            Open context preview
          </Button>
        </div>
      ) : visible.length === 0 ? (
        <p className="mt-4 text-[0.78rem] leading-relaxed text-ink-soft">
          No {STATUS_LABELS[filter].toLowerCase()} notes.
        </p>
      ) : (
        <ul className="mt-3 space-y-3">
          {visible.map((note) => {
            const hasStaleSource = note.anchors.some((anchor) => anchor.state === "stale");
            const busy = busyId === note.id;
            return (
              <li
                key={note.id}
                className="border border-rule bg-paper-raised/60 px-3 py-2.5"
                aria-labelledby={`advisory-note-${note.id}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h4
                        id={`advisory-note-${note.id}`}
                        className="break-words font-serif text-base leading-snug text-ink"
                      >
                        {note.title}
                      </h4>
                      {hasStaleSource ? (
                        <span className="inline-flex items-center gap-1 border border-vermilion/40 bg-vermilion/[0.06] px-1.5 py-0.5 font-mono text-[0.62rem] uppercase tracking-wide text-vermilion-deep">
                          <AlertTriangle className="size-3" aria-hidden="true" />
                          Source changed
                        </span>
                      ) : null}
                      <span className="border border-rule px-1.5 py-0.5 font-mono text-[0.62rem] uppercase tracking-wide text-ink-soft">
                        {STATUS_LABELS[note.status]}
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-[0.66rem] uppercase tracking-wide text-ink-faint">
                      {TEMPLATE_LABELS[note.templateId]} · template v{note.templateVersion}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void copyNote(note)}
                    >
                      <Copy className="size-3.5" aria-hidden="true" />
                      Copy note
                    </Button>
                    {note.status === "open" ? (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => void decide(note, "intentional")}
                        >
                          <Check className="size-3.5" aria-hidden="true" />
                          Mark intentional
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => void decide(note, "dismissed")}
                        >
                          <X className="size-3.5" aria-hidden="true" />
                          Dismiss
                        </Button>
                      </>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => void decide(note, "open")}
                      >
                        <RotateCcw className="size-3.5" aria-hidden="true" />
                        Reopen
                      </Button>
                    )}
                  </div>
                </div>

                <div className="mt-2 grid gap-3 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
                  <div className="space-y-2 text-[0.78rem] leading-relaxed">
                    {note.dimension?.trim() ? (
                      <div>
                        <h5 className="font-mono text-[0.64rem] uppercase tracking-[0.1em] text-ink-faint">
                          Dimension
                        </h5>
                        <p className="mt-0.5 whitespace-pre-wrap break-words text-ink">
                          {note.dimension}
                        </p>
                      </div>
                    ) : null}
                    <div>
                      <h5 className="font-mono text-[0.64rem] uppercase tracking-[0.1em] text-ink-faint">
                        Observation
                      </h5>
                      <p className="mt-0.5 whitespace-pre-wrap break-words text-ink">
                        {note.observation}
                      </p>
                    </div>
                    {note.suggestion.trim() ? (
                      <div>
                        <h5 className="font-mono text-[0.64rem] uppercase tracking-[0.1em] text-ink-faint">
                          Suggestion
                        </h5>
                        <p className="mt-0.5 whitespace-pre-wrap break-words text-ink-soft">
                          {note.suggestion}
                        </p>
                      </div>
                    ) : null}
                    {note.alternatives?.trim() ? (
                      <div>
                        <h5 className="font-mono text-[0.64rem] uppercase tracking-[0.1em] text-ink-faint">
                          Alternatives
                        </h5>
                        <p className="mt-0.5 whitespace-pre-wrap break-words text-ink-soft">
                          {note.alternatives}
                        </p>
                      </div>
                    ) : null}
                    {note.uncertainty?.trim() ? (
                      <div>
                        <h5 className="font-mono text-[0.64rem] uppercase tracking-[0.1em] text-ink-faint">
                          Uncertainty
                        </h5>
                        <p className="mt-0.5 whitespace-pre-wrap break-words text-ink-soft">
                          {note.uncertainty}
                        </p>
                      </div>
                    ) : null}
                  </div>

                  <div className="space-y-2">
                    <h5 className="font-mono text-[0.64rem] uppercase tracking-[0.1em] text-ink-faint">
                      Sources
                    </h5>
                    <ul className="space-y-2">
                      {note.anchors.map((anchor) => (
                        <li
                          key={anchor.id}
                          className={cn(
                            "border-l-2 bg-paper/70 py-1 pl-2.5 pr-2",
                            anchor.state === "stale" ? "border-vermilion/50" : "border-moss/60",
                          )}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="min-w-0 break-words text-[0.74rem] font-medium text-ink">
                              {anchorLabel(anchor)}
                            </p>
                            {anchor.state === "stale" ? (
                              <span className="font-mono text-[0.62rem] uppercase tracking-wide text-vermilion-deep">
                                Changed
                              </span>
                            ) : anchor.kind === "manuscript" ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="shrink-0"
                                onClick={() =>
                                  onOpenSource({
                                    documentId: anchor.documentId!,
                                    blockIndex: anchor.blockIndex!,
                                    excerpt: anchor.excerpt,
                                    revisionId: anchor.revisionId,
                                    charStart: anchor.charStart,
                                    charEnd: anchor.charEnd,
                                  })
                                }
                              >
                                <ExternalLink className="size-3.5" aria-hidden="true" />
                                Open passage
                              </Button>
                            ) : onOpenRecord &&
                              ["entity", "scene", "event"].includes(anchor.recordKind ?? "") ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="shrink-0"
                                onClick={() => onOpenRecord(anchor)}
                              >
                                <ExternalLink className="size-3.5" aria-hidden="true" />
                                Open record
                              </Button>
                            ) : null}
                          </div>
                          <p className="mt-0.5 max-h-32 overflow-y-auto whitespace-pre-wrap break-words text-[0.74rem] leading-relaxed text-ink-soft [overflow-wrap:anywhere]">
                            {anchor.excerpt}
                          </p>
                          {anchor.state === "stale" ? (
                            <p className="mt-1 text-[0.68rem] leading-relaxed text-ink-faint">
                              {anchor.staleReason ?? "This source changed since the note was made."}
                            </p>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <p className="mt-2 text-[0.66rem] leading-relaxed text-ink-faint">
                  Advisory only. No manuscript or canon text is edited.
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
