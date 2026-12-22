import { assertSameOrigin, handleRouteError, jsonOk } from "@/lib/api-response";
import { requireUser } from "@/lib/session";
import {
  disableOutfitSharing,
  enableOutfitSharing,
} from "@/server/services/outfit.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const user = await requireUser(request.headers);
    const { id } = await context.params;
    const result = await enableOutfitSharing(user.id, id);
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const user = await requireUser(request.headers);
    const { id } = await context.params;
    const result = await disableOutfitSharing(user.id, id);
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
