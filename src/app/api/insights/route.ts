import { NextRequest } from "next/server";
import { handleRouteError, jsonOk } from "@/lib/api-response";
import { requireAdmin } from "@/lib/session";
import { getStoreInsights } from "@/server/services/insights.service";
import { AudienceSchema } from "@/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    // Always enforce authenticated server-side ADMIN authorization.
    await requireAdmin(request.headers);
    const includeDemoParam = request.nextUrl.searchParams.get("includeDemoData");
    const includeDemoData = includeDemoParam !== "false";
    const audienceParam = request.nextUrl.searchParams.get("audience");
    const parsedAudience = audienceParam ? AudienceSchema.safeParse(audienceParam.toUpperCase()) : null;
    const audienceFilter = parsedAudience && parsedAudience.success ? parsedAudience.data : null;
    const insights = await getStoreInsights(includeDemoData, audienceFilter);
    return jsonOk(insights);
  } catch (err) {
    return handleRouteError(err);
  }
}
