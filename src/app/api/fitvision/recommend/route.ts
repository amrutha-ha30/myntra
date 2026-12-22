import { NextRequest } from "next/server";
import { handleRouteError, jsonOk } from "@/lib/api-response";
import { FitVisionRecommendSchema } from "@/schemas/fitvision";
import { getAllCatalogProductsForBuilder } from "@/server/services/catalog.service";
import { generateFitVisionRecommendations } from "@/server/domain/fitvision-engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = FitVisionRecommendSchema.parse(body);
    const catalog = await getAllCatalogProductsForBuilder();

    const result = generateFitVisionRecommendations({
      catalog,
      audience: parsed.audience,
      bodyProfile: parsed.bodyProfile ?? null,
      preferredFit: parsed.preferredFit,
      occasion: parsed.occasion,
      budgetPaise: parsed.budgetPaise,
      preferredColors: parsed.preferredColors,
      thirdSlotType: parsed.thirdSlotType,
      maxResults: 3,
    });

    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
