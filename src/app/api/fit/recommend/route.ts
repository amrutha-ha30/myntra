import { assertSameOrigin, handleRouteError, jsonOk } from "@/lib/api-response";
import { FitRecommendRequestSchema } from "@/schemas";
import { getFitRecommendation } from "@/server/services/fit.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const body = await request.json();
    const parsed = FitRecommendRequestSchema.parse(body);
    const result = await getFitRecommendation(parsed);
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
