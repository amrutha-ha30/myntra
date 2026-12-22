import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="ft-card mx-auto max-w-lg p-10 text-center my-12">
      <p className="text-xs font-semibold uppercase tracking-widest text-[var(--ft-brand)]">
        404 · Not Found
      </p>
      <h1 className="mt-2 text-2xl font-bold text-[var(--ft-ink)]">
        This page or shared look is unavailable
      </h1>
      <p className="mt-2 text-sm text-[var(--ft-ink-muted)]">
        The item may have been removed, or sharing may have been turned off by the owner.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button asChild>
          <Link href="/catalog">Discover Products</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/builder">Build a Look</Link>
        </Button>
      </div>
    </div>
  );
}
