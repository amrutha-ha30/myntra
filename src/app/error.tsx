"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Unhandled route error:", error.message);
  }, [error]);

  return (
    <div className="ft-card mx-auto max-w-lg p-8 text-center my-12">
      <h1 className="text-xl font-bold text-[var(--ft-ink)]">We hit a snag loading this page</h1>
      <p className="mt-2 text-sm text-[var(--ft-ink-muted)]">
        {error.message || "Please try again or return to the catalog."}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button onClick={reset}>Try again</Button>
        <Button variant="outline" asChild>
          <Link href="/catalog">Browse Catalog</Link>
        </Button>
      </div>
    </div>
  );
}
