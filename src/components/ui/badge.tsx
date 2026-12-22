import * as React from "react";
import { cn } from "@/lib/utils";

export type BadgeTone =
  | "neutral"
  | "brand"
  | "success"
  | "warning"
  | "danger"
  | "dark";

const toneMap: Record<BadgeTone, string> = {
  neutral: "bg-[var(--ft-surface-muted)] text-[var(--ft-ink-muted)] border-[var(--ft-border)]",
  brand: "bg-[var(--ft-brand-soft)] text-[var(--ft-brand)] border-[#f5cbd7]",
  success: "bg-[var(--ft-success-soft)] text-[var(--ft-success)] border-[#bbf7d0]",
  warning: "bg-[var(--ft-warning-soft)] text-[var(--ft-warning)] border-[#fed7aa]",
  danger: "bg-[var(--ft-danger-soft)] text-[var(--ft-danger)] border-[#fecaca]",
  dark: "bg-[var(--ft-ink)] text-white border-[var(--ft-ink)]",
};

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
}

export function Badge({ className, tone = "neutral", ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide",
        toneMap[tone],
        className,
      )}
      {...props}
    />
  );
}
