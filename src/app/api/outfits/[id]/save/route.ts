import { assertSameOrigin, handleRouteError, jsonOk } from "@/lib/api-response";
import { requireUser } from "@/lib/session";
import {
  removeOutfitBookmark,
  saveOutfitBookmark,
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
    const result = await saveOutfitBookmark(user.id, id);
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
    const result = await removeOutfitBookmark(user.id, id);
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
