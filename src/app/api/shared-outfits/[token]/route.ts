import { handleRouteError, jsonOk } from "@/lib/api-response";
import { getActiveUser } from "@/lib/session";
import { getSharedOutfitByToken } from "@/server/services/outfit.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await context.params;
    const viewer = await getActiveUser(request.headers);
    const outfit = await getSharedOutfitByToken(token, viewer?.id ?? null);
    return jsonOk(outfit);
  } catch (err) {
    return handleRouteError(err);
  }
}
