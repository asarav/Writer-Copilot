import { cn } from "@/lib/utils";

export type SaveTone = "saved" | "dirty" | "saving" | "error";

interface SaveIndicatorProps {
  tone: SaveTone;
  label: string;
  detail?: string;
  className?: string;
}

export function SaveIndicator({ tone, label, detail, className }: SaveIndicatorProps) {
  return (
    <div
      className={cn("flex items-center gap-2.5", className)}
      role="status"
      aria-live="polite"
      aria-label={detail ? `${label}. ${detail}` : label}
    >
      <span className="save-dot" data-tone={tone} aria-hidden="true" />
      <span className="flex flex-col leading-none">
        <span className="text-[0.73rem] font-medium text-ink-soft">{label}</span>
        {detail ? (
          <span className="mt-1 font-mono text-[0.58rem] uppercase tracking-[0.12em] text-ink-faint">
            {detail}
          </span>
        ) : null}
      </span>
    </div>
  );
}
