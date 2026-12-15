import { AlertTriangle, ExternalLink, X } from "lucide-react";
import type { EntityEvidence } from "@writer-copilot/contracts";
import { Button } from "@/components/ui/button";
import type { SourceOpenHandler } from "@/features/workspace/source-target";

export function EvidenceCard({
  evidence,
  onRemove,
  onOpenSource,
  removable = true,
}: {
  evidence: EntityEvidence;
  onRemove: () => void;
  onOpenSource: SourceOpenHandler;
  removable?: boolean;
}) {
  const current = evidence.status === "current" && evidence.isCurrentRevision;
  return (
    <li className="border-l-2 border-rule-strong pl-3">
      <blockquote className="font-serif text-[0.86rem] leading-relaxed text-ink-soft">
        “{evidence.excerpt}”
      </blockquote>
      <p className="mt-1 font-mono text-micro uppercase tracking-[0.09em] text-ink-faint">
        {evidence.documentTitle} · revision {evidence.revisionNumber} · {evidence.blockId}
      </p>
      {!current ? (
        <p className="mt-1 flex items-start gap-1.5 text-meta leading-relaxed text-brass-deep">
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
          Stale anchor. {evidence.staleReason ?? "The source changed."}
        </p>
      ) : null}
      <div className="mt-1 flex flex-wrap items-center gap-1">
        {current ? (
          <Button
            size="sm"
            variant="quiet"
            onClick={() =>
              onOpenSource({
                documentId: evidence.documentId,
                blockIndex: evidence.blockIndex,
                excerpt: evidence.excerpt,
                revisionId: evidence.revisionId,
                charStart: evidence.charStart,
                charEnd: evidence.charEnd,
              })
            }
            aria-label={`Open source for ${evidence.documentTitle}`}
          >
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
            Open source
          </Button>
        ) : (
          <span className="px-2 py-1 text-meta text-ink-faint">The quoted passage stays here.</span>
        )}
        {removable ? (
          <Button
            size="icon-sm"
            variant="quiet"
            onClick={onRemove}
            aria-label={`Remove evidence from ${evidence.documentTitle}`}
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </Button>
        ) : null}
      </div>
    </li>
  );
}
