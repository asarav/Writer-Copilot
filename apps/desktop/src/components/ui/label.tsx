import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Label({ className, ...props }: ComponentProps<"label">) {
  return <label className={cn("eyebrow block text-ink-faint", className)} {...props} />;
}

export function FieldError({ children }: { children?: string | null }) {
  if (!children) return null;
  return (
    <p
      role="alert"
      className="mt-3 border-l-2 border-vermilion bg-vermilion/[0.055] px-3 py-2 text-sm text-vermilion-deep"
    >
      {children}
    </p>
  );
}
