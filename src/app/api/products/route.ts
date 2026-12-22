import { NextRequest } from "next/server";
import { handleRouteError, jsonOk } from "@/lib/api-response";
import { CatalogQuerySchema } from "@/schemas";
import { listCatalogProducts } from "@/server/services/catalog.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const getAll = (key: string) => {
      const vals = sp.getAll(key);
      if (vals.length === 0) return undefined;
      return vals.length === 1 ? vals[0] : vals;
    };

    const parsed = CatalogQuerySchema.parse({
      q: sp.get("q") ?? undefined,
      category: getAll("category"),
      occasion: getAll("occasion"),
      size: getAll("size"),
      minPrice: sp.get("minPrice") ?? undefined,
      maxPrice: sp.get("maxPrice") ?? undefined,
      sort: sp.get("sort") ?? undefined,
      page: sp.get("page") ?? undefined,
      pageSize: sp.get("pageSize") ?? undefined,
    });

    const result = await listCatalogProducts(parsed);
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
