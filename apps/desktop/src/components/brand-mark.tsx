import { cn } from "@/lib/utils";

interface BrandMarkProps {
  compact?: boolean;
  tone?: "ink" | "cream";
  className?: string;
}

export function BrandMark({ compact = false, tone = "ink", className }: BrandMarkProps) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <svg
        viewBox="0 0 36 36"
        className="h-9 w-9 shrink-0"
        role="img"
        aria-label="Writer Copilot mark"
      >
        <rect width="36" height="36" fill="var(--color-vermilion)" />
        <path
          d="M9 10.5 13.2 25l4.8-9.6L22.8 25 27 10.5"
          fill="none"
          stroke="var(--color-cream)"
          strokeWidth="1.7"
          strokeLinecap="square"
          strokeLinejoin="miter"
        />
        <path d="M9 27.5h18" stroke="var(--color-cream)" strokeWidth="1" opacity="0.55" />
      </svg>
      <span className="flex flex-col">
        <span
          className={cn(
            "font-serif text-[1.35rem] leading-none tracking-[-0.01em]",
            tone === "cream" ? "text-cream" : "text-ink",
          )}
        >
          Writer Copilot
        </span>
        {compact ? null : (
          <span
            className={cn(
              "eyebrow mt-1.5 text-[0.55rem] tracking-[0.3em]",
              tone === "cream" ? "text-cream/60" : "text-ink-faint",
            )}
          >
            A local writing room
          </span>
        )}
      </span>
    </div>
  );
}
