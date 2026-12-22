"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import {
  ALL_FILTER_SIZES,
  AUDIENCE_LABELS,
  AUDIENCES,
  CATEGORY_LABELS,
  DEFAULT_CATALOG_PAGE_SIZE,
  OCCASION_LABELS,
} from "@/lib/constants";
import { formatINR } from "@/lib/currency";
import type { Audience, CatalogListResponse, Occasion, ProductCategory } from "@/types";
import { ProductCard } from "@/components/catalog/product-card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label, SelectNative, Skeleton } from "@/components/ui/fields";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { EmptyState, ErrorBanner } from "@/components/empty-state";

interface CatalogBrowserProps {
  initialData: CatalogListResponse;
}

const CATEGORIES: ProductCategory[] = ["TOP", "BOTTOM", "FOOTWEAR", "ACCESSORY"];
const OCCASIONS: Occasion[] = ["OFFICE", "CASUAL", "ETHNIC", "PARTY"];

function parseList(raw: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function CatalogBrowser({ initialData }: CatalogBrowserProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [data, setData] = React.useState<CatalogListResponse>(initialData);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [priceError, setPriceError] = React.useState<string | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = React.useState(false);

  const qParam = searchParams.get("q") ?? "";
  const audienceParam = parseList(searchParams.get("audience"));
  const categoryParam = parseList(searchParams.get("category"));
  const occasionParam = parseList(searchParams.get("occasion"));
  const sizeParam = parseList(searchParams.get("size"));
  const minPriceParam = searchParams.get("minPrice") ?? "";
  const maxPriceParam = searchParams.get("maxPrice") ?? "";
  const sortParam = searchParams.get("sort") ?? "recommended";
  const pageParam = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);

  const [searchDraft, setSearchDraft] = React.useState(qParam);
  const [syncedQ, setSyncedQ] = React.useState(qParam);
  if (syncedQ !== qParam) {
    setSyncedQ(qParam);
    setSearchDraft(qParam);
  }

  const priceSyncKey = `${minPriceParam}:${maxPriceParam}`;
  const [syncedPriceKey, setSyncedPriceKey] = React.useState(priceSyncKey);
  const [minRupeesDraft, setMinRupeesDraft] = React.useState(
    minPriceParam ? String(Math.round(Number(minPriceParam) / 100)) : "",
  );
  const [maxRupeesDraft, setMaxRupeesDraft] = React.useState(
    maxPriceParam ? String(Math.round(Number(maxPriceParam) / 100)) : "",
  );
  if (syncedPriceKey !== priceSyncKey) {
    setSyncedPriceKey(priceSyncKey);
    setMinRupeesDraft(minPriceParam ? String(Math.round(Number(minPriceParam) / 100)) : "");
    setMaxRupeesDraft(maxPriceParam ? String(Math.round(Number(maxPriceParam) / 100)) : "");
  }

  const updateParams = React.useCallback(
    (updates: Record<string, string | null>, resetPage = true) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [key, val] of Object.entries(updates)) {
        if (!val) next.delete(key);
        else next.set(key, val);
      }
      if (resetPage) next.delete("page");
      const qs = next.toString();
      router.push(qs ? `/catalog?${qs}` : "/catalog", { scroll: false });
    },
    [router, searchParams],
  );

  // Debounce search input
  React.useEffect(() => {
    if (searchDraft === qParam) return;
    const handle = window.setTimeout(() => {
      updateParams({ q: searchDraft.trim() || null }, true);
    }, 300);
    return () => window.clearTimeout(handle);
  }, [searchDraft, qParam, updateParams]);

  const toggleGroupValue = (key: "audience" | "category" | "occasion" | "size", value: string) => {
    const current = parseList(searchParams.get(key));
    const exists = current.includes(value);
    const next = exists ? current.filter((v) => v !== value) : [...current, value];
    updateParams({ [key]: next.length > 0 ? next.join(",") : null }, true);
  };

  const applyPriceRange = () => {
    const min = minRupeesDraft.trim() ? Math.max(0, Math.round(Number(minRupeesDraft) * 100)) : null;
    const max = maxRupeesDraft.trim() ? Math.max(0, Math.round(Number(maxRupeesDraft) * 100)) : null;
    if (min !== null && max !== null && min > max) {
      setPriceError("Minimum price cannot exceed maximum price.");
      return;
    }
    setPriceError(null);
    updateParams(
      {
        minPrice: min !== null && Number.isFinite(min) ? String(min) : null,
        maxPrice: max !== null && Number.isFinite(max) ? String(max) : null,
      },
      true,
    );
  };

  const clearAllFilters = () => {
    setSearchDraft("");
    setMinRupeesDraft("");
    setMaxRupeesDraft("");
    setPriceError(null);
    router.push("/catalog", { scroll: false });
  };

  // Fetch filtered products from API whenever URL searchParams change (aborting stale requests)
  const queryString = searchParams.toString();
  const [reloadTick, setReloadTick] = React.useState(0);
  const firstMount = React.useRef(true);

  React.useEffect(() => {
    if (firstMount.current) {
      firstMount.current = false;
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    const apiParams = new URLSearchParams(queryString);
    if (!apiParams.has("pageSize")) {
      apiParams.set("pageSize", String(DEFAULT_CATALOG_PAGE_SIZE));
    }

    apiRequest<CatalogListResponse>(`/api/products?${apiParams.toString()}`, {
      signal: controller.signal,
    })
      .then((res) => {
        setData(res);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Failed to load catalog.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [queryString, reloadTick]);

  const activeChips: Array<{ label: string; onRemove: () => void }> = [];
  if (qParam) {
    activeChips.push({
      label: `Search: "${qParam}"`,
      onRemove: () => {
        setSearchDraft("");
        updateParams({ q: null });
      },
    });
  }
  for (const a of audienceParam) {
    activeChips.push({
      label: AUDIENCE_LABELS[a as Audience] ?? a,
      onRemove: () => toggleGroupValue("audience", a),
    });
  }
  for (const c of categoryParam) {
    activeChips.push({
      label: CATEGORY_LABELS[c as ProductCategory] ?? c,
      onRemove: () => toggleGroupValue("category", c),
    });
  }
  for (const o of occasionParam) {
    activeChips.push({
      label: OCCASION_LABELS[o as Occasion] ?? o,
      onRemove: () => toggleGroupValue("occasion", o),
    });
  }
  for (const s of sizeParam) {
    activeChips.push({
      label: `Size: ${s === "ONE_SIZE" ? "One Size" : s}`,
      onRemove: () => toggleGroupValue("size", s),
    });
  }
  if (minPriceParam) {
    activeChips.push({
      label: `Min ${formatINR(Number(minPriceParam))}`,
      onRemove: () => updateParams({ minPrice: null }),
    });
  }
  if (maxPriceParam) {
    activeChips.push({
      label: `Max ${formatINR(Number(maxPriceParam))}`,
      onRemove: () => updateParams({ maxPrice: null }),
    });
  }

  const filterPanel = (
    <div className="space-y-6">
      <div>
        <Label className="block mb-2.5">Section (includes Unisex)</Label>
        <div className="flex flex-wrap gap-1.5">
          {AUDIENCES.map((aud) => {
            const active = audienceParam.includes(aud);
            return (
              <button
                key={aud}
                type="button"
                aria-pressed={active}
                onClick={() => toggleGroupValue("audience", aud)}
                className={`min-h-9 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? "border-[var(--ft-ink)] bg-[var(--ft-ink)] text-white"
                    : "border-[var(--ft-border-strong)] bg-white text-[var(--ft-ink)] hover:bg-[var(--ft-surface-muted)]"
                }`}
              >
                {AUDIENCE_LABELS[aud]}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <Label className="block mb-2.5">Category</Label>
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => {
            const active = categoryParam.includes(cat);
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => toggleGroupValue("category", cat)}
                className={`min-h-9 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? "border-[var(--ft-brand)] bg-[var(--ft-brand)] text-white"
                    : "border-[var(--ft-border-strong)] bg-white text-[var(--ft-ink)] hover:bg-[var(--ft-surface-muted)]"
                }`}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <Label className="block mb-2.5">Occasion</Label>
        <div className="flex flex-wrap gap-1.5">
          {OCCASIONS.map((occ) => {
            const active = occasionParam.includes(occ);
            return (
              <button
                key={occ}
                type="button"
                aria-pressed={active}
                onClick={() => toggleGroupValue("occasion", occ)}
                className={`min-h-9 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? "border-[var(--ft-brand)] bg-[var(--ft-brand)] text-white"
                    : "border-[var(--ft-border-strong)] bg-white text-[var(--ft-ink)] hover:bg-[var(--ft-surface-muted)]"
                }`}
              >
                {OCCASION_LABELS[occ]}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <Label className="block mb-2.5">In-stock Size</Label>
        <div className="flex flex-wrap gap-1.5">
          {ALL_FILTER_SIZES.map((sz) => {
            const active = sizeParam.includes(sz);
            return (
              <button
                key={sz}
                type="button"
                aria-pressed={active}
                onClick={() => toggleGroupValue("size", sz)}
                className={`min-h-9 min-w-10 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? "border-[var(--ft-ink)] bg-[var(--ft-ink)] text-white"
                    : "border-[var(--ft-border-strong)] bg-white text-[var(--ft-ink)] hover:bg-[var(--ft-surface-muted)]"
                }`}
              >
                {sz === "ONE_SIZE" ? "One Size" : sz}
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 text-[11px] text-[var(--ft-ink-subtle)]">
          Matches only active variants with stock &gt; 0.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          applyPriceRange();
        }}
      >
        <Label className="block mb-2.5">Price Range (₹)</Label>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="min-price-input" className="sr-only">Minimum price in rupees</label>
            <Input
              id="min-price-input"
              type="number"
              min={0}
              placeholder="Min ₹"
              value={minRupeesDraft}
              onChange={(e) => {
                setMinRupeesDraft(e.target.value);
                setPriceError(null);
              }}
            />
          </div>
          <div>
            <label htmlFor="max-price-input" className="sr-only">Maximum price in rupees</label>
            <Input
              id="max-price-input"
              type="number"
              min={0}
              placeholder="Max ₹"
              value={maxRupeesDraft}
              onChange={(e) => {
                setMaxRupeesDraft(e.target.value);
                setPriceError(null);
              }}
            />
          </div>
        </div>
        {priceError ? (
          <p role="alert" className="mt-1.5 text-xs font-medium text-[var(--ft-danger)]">
            {priceError}
          </p>
        ) : null}
        <Button type="submit" variant="outline" size="sm" className="mt-2 w-full min-h-9">
          Apply Price
        </Button>
      </form>

      {activeChips.length > 0 ? (
        <Button variant="ghost" size="sm" className="w-full" onClick={clearAllFilters}>
          Clear all filters
        </Button>
      ) : null}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ft-ink)]">
            Discover Catalog
          </h1>
          <p aria-live="polite" className="mt-1 text-sm text-[var(--ft-ink-muted)]">
            {data.total} curated {data.total === 1 ? "piece" : "pieces"} · Filter by occasion, category, price, or available size.
          </p>
        </div>

        <div className="flex w-full sm:w-auto flex-wrap items-center gap-2 min-w-0">
          <div className="relative w-full min-w-0 flex-1 sm:flex-none sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ft-ink-subtle)]" />
            <Input
              aria-label="Search products"
              placeholder="Search shirts, kurtas, brand..."
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              className="pl-9 pr-9"
            />
            {searchDraft ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setSearchDraft("");
                  updateParams({ q: null }, true);
                }}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--ft-ink-subtle)] hover:bg-[var(--ft-surface-muted)] hover:text-[var(--ft-ink)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          <SelectNative
            aria-label="Sort products"
            value={sortParam}
            onChange={(e) => updateParams({ sort: e.target.value }, true)}
            className="w-auto min-w-[155px]"
          >
            <option value="recommended">Recommended</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="newest">Newest</option>
          </SelectNative>

          <Dialog open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" className="lg:hidden">
                <SlidersHorizontal className="h-4 w-4" />
                Filters
                {activeChips.length > 0 ? (
                  <Badge tone="brand" className="ml-1 px-1.5 py-0">
                    {activeChips.length}
                  </Badge>
                ) : null}
              </Button>
            </DialogTrigger>
            <DialogContent
              title="Filter Catalog"
              description="Filters combine with AND across groups and OR within each group."
            >
              {filterPanel}
              <Button className="mt-6 w-full" onClick={() => setMobileFiltersOpen(false)}>
                View {data.total} Results
              </Button>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Active filter chips */}
      {activeChips.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          {activeChips.map((chip) => (
            <button
              key={chip.label}
              type="button"
              aria-label={`Remove filter: ${chip.label}`}
              onClick={chip.onRemove}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-[#f5cbd7] bg-[var(--ft-brand-soft)] px-3 py-1 text-xs font-medium text-[var(--ft-brand)] hover:bg-[#fae2e8] cursor-pointer"
            >
              {chip.label}
              <X className="h-3 w-3" />
            </button>
          ))}
          <button
            type="button"
            onClick={clearAllFilters}
            className="text-xs font-semibold text-[var(--ft-ink-muted)] underline hover:text-[var(--ft-ink)] cursor-pointer ml-1"
          >
            Clear all
          </button>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[248px_1fr] lg:items-start">
        <aside
          aria-label="Catalog filters"
          className="hidden lg:block ft-card p-5 sticky top-24"
        >
          {filterPanel}
        </aside>

        <div className="space-y-6 min-w-0">
          {error ? (
            <ErrorBanner
              message={error}
              onRetry={() => setReloadTick((t) => t + 1)}
            />
          ) : null}

          {loading ? (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4" aria-busy="true">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <Skeleton className="aspect-[5/6] w-full rounded-xl" />
                  <Skeleton className="h-3.5 w-20" />
                  <Skeleton className="h-4 w-32" />
                </div>
              ))}
            </div>
          ) : data.items.length === 0 ? (
            <EmptyState
              title="No products match these filters"
              description="Try removing a size or price cap, or broadening your occasion filter to see matching pieces."
              action={
                <Button onClick={clearAllFilters}>Clear all filters</Button>
              }
            />
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                {data.items.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>

              {/* Pagination */}
              {data.totalPages > 1 ? (
                <nav
                  aria-label="Catalog pagination"
                  className="flex items-center justify-between border-t border-[var(--ft-border)] pt-4"
                >
                  <p className="text-xs text-[var(--ft-ink-muted)]">
                    Page {pageParam} of {data.totalPages} ({data.total} items)
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={pageParam <= 1}
                      onClick={() => updateParams({ page: String(pageParam - 1) }, false)}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={pageParam >= data.totalPages}
                      onClick={() => updateParams({ page: String(pageParam + 1) }, false)}
                    >
                      Next
                    </Button>
                  </div>
                </nav>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
