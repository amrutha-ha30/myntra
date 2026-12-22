import { assertSameOrigin, handleRouteError, jsonOk } from "@/lib/api-response";
import { requireUser } from "@/lib/session";
import { UpdateOutfitSchema } from "@/schemas";
import {
  deleteOutfit,
  getOutfitById,
  updateOutfit,
} from "@/server/services/outfit.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireUser(request.headers);
    const { id } = await context.params;
    const outfit = await getOutfitById(id, user.id);
    return jsonOk(outfit);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const user = await requireUser(request.headers);
    const { id } = await context.params;
    const body = await request.json();
    const parsed = UpdateOutfitSchema.parse(body);
    const updated = await updateOutfit(user.id, id, parsed);
    return jsonOk(updated);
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
    const result = await deleteOutfit(user.id, id);
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
