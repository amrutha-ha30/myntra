import * as React from "react";
import { cn } from "@/lib/utils";

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "ft-card flex flex-col items-center justify-center px-6 py-12 text-center",
        className,
      )}
    >
      {icon ? (
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--ft-surface-muted)] text-[var(--ft-ink-muted)]">
          {icon}
        </div>
      ) : null}
      <h2 className="text-base font-semibold text-[var(--ft-ink)]">{title}</h2>
      <p className="mt-1.5 max-w-md text-sm text-[var(--ft-ink-muted)]">{description}</p>
      {action ? <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div> : null}
    </div>
  );
}

export function ErrorBanner({
  title = "Something went wrong",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-[#fecaca] bg-[var(--ft-danger-soft)] p-4 text-sm text-[var(--ft-danger)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
    >
      <div>
        <p className="font-semibold">{title}</p>
        <p className="mt-0.5 text-xs text-[#991b1b]">{message}</p>
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 rounded-lg border border-[#f87171] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--ft-danger)] hover:bg-[#fef2f2] cursor-pointer"
        >
          Try again
        </button>
      ) : null}
    </div>
  );
}
