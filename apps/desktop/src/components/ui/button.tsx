import { forwardRef, type ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-none font-sans text-sm font-medium transition-[background-color,color,border-color,transform] duration-200 ease-[var(--ease-soft)] disabled:pointer-events-none disabled:opacity-45 active:translate-y-px",
  {
    variants: {
      variant: {
        primary: "bg-ink text-cream hover:bg-ink-2 focus-visible:outline-vermilion",
        accent: "bg-vermilion text-cream hover:bg-vermilion-deep focus-visible:outline-ink",
        outline:
          "border border-rule-strong bg-transparent text-ink hover:border-ink hover:bg-paper-raised",
        ghost: "text-ink-soft hover:bg-ink/[0.055] hover:text-ink",
        quiet: "text-ink-faint hover:text-ink",
        sidebar:
          "text-cream/65 hover:bg-white/[0.06] hover:text-cream focus-visible:outline-vermilion-soft",
        "sidebar-solid":
          "border border-white/10 bg-white/[0.06] text-cream hover:bg-white/[0.1] focus-visible:outline-vermilion-soft",
        danger: "text-vermilion hover:bg-vermilion/10",
      },
      size: {
        sm: "h-8 px-3 text-xs tracking-wide",
        md: "h-10 px-4",
        lg: "h-12 px-6 text-[0.95rem]",
        icon: "h-9 w-9",
        "icon-sm": "h-7 w-7",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

export interface ButtonProps
  extends ComponentProps<"button">, VariantProps<typeof buttonVariants> {}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  ),
);

Button.displayName = "Button";

export { buttonVariants };
