import { useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { modShortcut } from "@/lib/shortcuts";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const TERMS: Array<{ term: string; definition: string }> = [
  {
    term: "Canon",
    definition:
      "Records and facts that the project currently treats as true for the story. Derived suggestions are not canon until you confirm them.",
  },
  {
    term: "Rights",
    definition:
      "Publication status and usage notes on visual assets. A right is a recorded attribution, licence, or restriction, not an automatic clearance.",
  },
  {
    term: "Frame",
    definition:
      "A narrative context such as the present story, a flashback, or a hypothetical. Facts, relationships, and timeline records can belong to a frame.",
  },
  {
    term: "Evidence",
    definition:
      "A saved citation to a committed manuscript passage. Evidence points to a revision and block range; it never changes the manuscript.",
  },
  {
    term: "Review",
    definition:
      "A decision you make on a derived item such as a mention, proposal, continuity finding, or editorial signal. Nothing is accepted automatically.",
  },
  {
    term: "Signal",
    definition:
      "A fixed, local writing observation from simple rules. It is not a quality score, and no AI or network service is used.",
  },
  {
    term: "Local draft",
    definition:
      "Optional advice from a model on this computer. Nothing runs until you click Run local draft, and the raw draft never edits the manuscript or canon by itself.",
  },
  {
    term: "Advisory note",
    definition:
      "A cited suggestion extracted from a local draft. Each note points to a committed passage or record. Changed sources are marked stale, and you decide whether to act on the note.",
  },
  {
    term: "Research note",
    definition:
      "An offline record of your own question, finding, certainty, and linked sources. A research note never edits the manuscript, canon, or other records automatically.",
  },
  {
    term: "Source",
    definition:
      "A citation you enter for a research note. URLs are stored as citation text only; the app never fetches or opens them.",
  },
];

export function TermsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <p className="eyebrow text-vermilion">Glossary</p>
          <DialogTitle>Terms</DialogTitle>
          <DialogDescription>
            Short definitions for words used across the Project desk.
          </DialogDescription>
        </DialogHeader>
        <dl className="mt-4 space-y-3">
          {TERMS.map((entry) => (
            <div key={entry.term}>
              <dt className="text-[0.78rem] font-medium text-ink">{entry.term}</dt>
              <dd className="mt-0.5 text-[0.72rem] leading-relaxed text-ink-soft">
                {entry.definition}
              </dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}

export function StartHereCard({
  projectId,
  documentCount,
}: {
  projectId: string;
  documentCount: number;
}) {
  const storageKey = `writer-copilot:start-here-dismissed:${projectId}`;
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(storageKey) === "1";
    } catch {
      return false;
    }
  });
  const [termsOpen, setTermsOpen] = useState(false);

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(storageKey, "1");
    } catch {
      // Storage may be unavailable in private preview contexts.
    }
  };

  return (
    <section
      aria-labelledby="start-here-heading"
      className="mt-6 border border-rule bg-paper/70 p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="eyebrow text-vermilion">Start here</p>
          <h3 id="start-here-heading" className="mt-1 font-serif text-lg text-ink">
            A local writing workspace
          </h3>
          <p className="mt-1 text-[0.72rem] leading-relaxed text-ink-soft">
            No AI runs by default. Writer Copilot keeps your manuscript and story records in local
            files. Checks use fixed local rules, and nothing edits your manuscript automatically.
          </p>
        </div>
        {!dismissed ? (
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss Start here card"
            className="rounded-sm p-1 text-ink-faint hover:text-ink"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>
      {!dismissed ? (
        <ol className="mt-3 grid gap-2 text-[0.72rem] text-ink-soft sm:grid-cols-2">
          <li>
            <span className="font-medium text-ink">1. Open Go to.</span> Press {modShortcut("K")} to
            jump between chapters, project views, and stored records.
          </li>
          <li>
            <span className="font-medium text-ink">2. Add entities.</span> Create characters,
            locations, organizations, and relationships, with evidence when it matters.
          </li>
          <li>
            <span className="font-medium text-ink">3. Organise narrative structure.</span> Group
            text into scenes and events, frames, and timelines.
          </li>
          <li>
            <span className="font-medium text-ink">4. Review derived records.</span> Confirm or
            reject mentions, proposals, continuity findings, and editorial signals in Review.
          </li>
          <li>
            {documentCount > 0 ? (
              <>
                <span className="font-medium text-ink">5. Export or archive.</span> Export a copy or
                archive; archived projects stay on disk and can be restored.
              </>
            ) : (
              <>
                <span className="font-medium text-ink">5. Start writing or import.</span> Begin a
                chapter or bring in a draft; export or archive when you are ready.
              </>
            )}
          </li>
        </ol>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => setTermsOpen(true)}>
          Terms
        </Button>
        {dismissed ? (
          <span className="text-meta text-ink-faint">Start here card dismissed</span>
        ) : null}
      </div>
      <TermsDialog open={termsOpen} onOpenChange={setTermsOpen} />
    </section>
  );
}
