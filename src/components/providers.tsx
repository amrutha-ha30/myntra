"use client";

import * as React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ToastItem {
  id: number;
  title: string;
  description?: string;
  tone: "success" | "error" | "info";
}

interface ToastContextValue {
  notify: (item: Omit<ToastItem, "id">) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const ctx = React.useContext(ToastContext);
  if (!ctx) {
    return {
      notify: () => {
        /* no-op outside provider */
      },
    };
  }
  return ctx;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      }),
  );

  const [toasts, setToasts] = React.useState<ToastItem[]>([]);
  const nextId = React.useRef(1);

  const notify = React.useCallback((item: Omit<ToastItem, "id">) => {
    const id = nextId.current++;
    setToasts((prev) => [...prev.slice(-3), { ...item, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <ToastContext.Provider value={{ notify }}>
        {children}
        <div
          aria-live="polite"
          className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-[calc(100vw-32px)] pointer-events-none"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              role={t.tone === "error" ? "alert" : "status"}
              className={cn(
                "pointer-events-auto flex items-start gap-2.5 rounded-xl border bg-white p-3.5 shadow-lg text-sm",
                t.tone === "success" && "border-[#bbf7d0]",
                t.tone === "error" && "border-[#fecaca]",
                t.tone === "info" && "border-[var(--ft-border-strong)]",
              )}
            >
              {t.tone === "success" ? (
                <CheckCircle2 className="h-4 w-4 text-[var(--ft-success)] shrink-0 mt-0.5" />
              ) : t.tone === "error" ? (
                <AlertCircle className="h-4 w-4 text-[var(--ft-danger)] shrink-0 mt-0.5" />
              ) : (
                <Info className="h-4 w-4 text-[var(--ft-brand)] shrink-0 mt-0.5" />
              )}
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-[var(--ft-ink)]">{t.title}</p>
                {t.description ? (
                  <p className="text-xs text-[var(--ft-ink-muted)] mt-0.5">{t.description}</p>
                ) : null}
              </div>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                className="inline-flex h-8 w-8 shrink-0 -mr-1.5 -mt-1.5 items-center justify-center rounded-md text-[var(--ft-ink-subtle)] hover:bg-[var(--ft-surface-muted)] hover:text-[var(--ft-ink)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </ToastContext.Provider>
    </QueryClientProvider>
  );
}
