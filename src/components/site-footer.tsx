import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-[var(--ft-border)] bg-white">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-[var(--ft-ink)]">FitTogether</p>
          <p className="mt-0.5 text-xs text-[var(--ft-ink-subtle)] max-w-lg">
            Hackathon prototype storefront with deterministic rule-based outfit matching, size-confidence estimates, and free Hugging Face ZeroGPU virtual try-on. No real payments are collected.
          </p>
        </div>
        <nav aria-label="Footer navigation" className="flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-[var(--ft-ink-muted)]">
          <Link href="/catalog" className="hover:text-[var(--ft-brand)] py-1">Discover</Link>
          <Link href="/builder" className="hover:text-[var(--ft-brand)] py-1">Outfit Builder</Link>
          <Link href="/fitvision" className="hover:text-[var(--ft-brand)] py-1">FitVision AI</Link>
          <Link href="/lookbook" className="hover:text-[var(--ft-brand)] py-1">My Looks</Link>
          <Link href="/orders" className="hover:text-[var(--ft-brand)] py-1">Orders</Link>
          <Link href="/insights" className="hover:text-[var(--ft-brand)] py-1">Store Insights</Link>
        </nav>
      </div>
    </footer>
  );
}
