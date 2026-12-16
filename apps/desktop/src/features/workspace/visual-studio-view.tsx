import { useState } from "react";
import { cn } from "@/lib/utils";
import { VisualAssetsView } from "@/features/workspace/visual-assets-view";
import { VisualBoardsView } from "@/features/workspace/visual-boards-view";
import { VISUALS_SECTIONS, type VisualsSection } from "@/features/workspace/workspace-navigation";

export type { VisualsSection };

export function VisualsStudioView({
  section: controlledSection,
  onSectionChange,
}: {
  section?: VisualsSection;
  onSectionChange?: (section: VisualsSection) => void;
} = {}) {
  const [internalSection, setInternalSection] = useState<VisualsSection>("library");
  const section = controlledSection ?? internalSection;
  const setSection = onSectionChange ?? setInternalSection;
  return (
    <div
      role="tabpanel"
      id="project-panel-visuals"
      aria-labelledby="project-tab-visuals"
      className="p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-serif text-[1.6rem] leading-tight text-ink">Visuals</h2>
        <div
          role="group"
          aria-label="Visuals sections"
          className="inline-flex shrink-0 border border-rule bg-paper-raised/60 p-0.5"
        >
          {VISUALS_SECTIONS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={section === value}
              onClick={() => setSection(value)}
              className={cn(
                "border px-3 py-1.5 font-mono text-micro uppercase tracking-[0.1em] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion",
                section === value
                  ? "border-ink bg-ink text-paper"
                  : "border-transparent text-ink-soft hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-1 text-sm leading-relaxed text-ink-soft">
        Keep local images and provenance. Mark canon and rights yourself; nothing is fetched or
        generated.
      </p>
      {section === "library" ? <VisualAssetsView /> : <VisualBoardsView />}
    </div>
  );
}
