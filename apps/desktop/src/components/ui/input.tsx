import { forwardRef, type ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const Input = forwardRef<HTMLInputElement, ComponentProps<"input">>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        "h-11 w-full border-0 border-b border-rule bg-transparent px-0 text-[0.95rem] text-ink outline-none transition-colors placeholder:text-ink-faint focus:border-vermilion focus:ring-0",
        className,
      )}
      {...props}
    />
  ),
);

Input.displayName = "Input";
