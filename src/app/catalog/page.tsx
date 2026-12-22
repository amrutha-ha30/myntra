import { Suspense } from "react";
import { CatalogBrowser } from "@/components/catalog/catalog-browser";
import { CatalogQuerySchema } from "@/schemas";
import { listCatalogProducts } from "@/server/services/catalog.service";
import type { CatalogListResponse } from "@/types";
import { DEFAULT_CATALOG_PAGE_SIZE } from "@/lib/constants";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Catalog",
};

interface CatalogPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function CatalogPage({ searchParams }: CatalogPageProps) {
  const sp = await searchParams;
  const get = (k: string) => {
    const v = sp[k];
    return Array.isArray(v) ? v[0] : v;
  };
  const parsed = CatalogQuerySchema.safeParse({
    q: get("q"),
    category: sp.category,
    occasion: sp.occasion,
    size: sp.size,
    minPrice: get("minPrice"),
    maxPrice: get("maxPrice"),
    sort: get("sort") ?? "recommended",
    page: get("page") ?? "1",
    pageSize: get("pageSize") ?? String(DEFAULT_CATALOG_PAGE_SIZE),
  });

  let initialData: CatalogListResponse = {
    items: [],
    total: 0,
    page: 1,
    pageSize: DEFAULT_CATALOG_PAGE_SIZE,
    totalPages: 1,
    facets: { priceRangePaise: { min: 0, max: 500_000 } },
  };

  try {
    if (parsed.success) {
      initialData = await listCatalogProducts(parsed.data);
    }
  } catch {
    // Render graceful empty state if database is not reachable yet
  }

  return (
    <Suspense fallback={<div className="text-sm text-[var(--ft-ink-muted)]">Loading catalog...</div>}>
      <CatalogBrowser initialData={initialData} />
    </Suspense>
  );
}
