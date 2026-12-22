import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cn } from "@/lib/utils";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "ghost"
  | "danger"
  | "subtle";

export type ButtonSize = "sm" | "md" | "lg" | "icon";

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    "bg-[var(--ft-brand)] text-white hover:bg-[var(--ft-brand-hover)] active:scale-[0.99] shadow-xs",
  secondary:
    "bg-[var(--ft-ink)] text-white hover:bg-[#32302d] active:scale-[0.99]",
  outline:
    "bg-white text-[var(--ft-ink)] border border-[var(--ft-border-strong)] hover:bg-[var(--ft-surface-muted)]",
  ghost:
    "bg-transparent text-[var(--ft-ink)] hover:bg-[var(--ft-surface-muted)]",
  danger:
    "bg-[var(--ft-danger)] text-white hover:bg-[#991b1b]",
  subtle:
    "bg-[var(--ft-brand-soft)] text-[var(--ft-brand)] hover:bg-[#fae2e8]",
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs rounded-md gap-1.5",
  md: "h-10 px-4 text-sm rounded-lg gap-2",
  lg: "h-11 px-6 text-sm font-semibold rounded-lg gap-2",
  icon: "h-9 w-9 rounded-lg p-0",
};

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      asChild = false,
      type = "button",
      ...props
    },
    ref,
  ) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : type}
        className={cn(
          "inline-flex items-center justify-center whitespace-nowrap font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
          variantStyles[variant],
          sizeStyles[size],
          className,
        )}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";
