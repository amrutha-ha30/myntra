import { NextRequest } from "next/server";
import { assertSameOrigin, handleRouteError, jsonOk } from "@/lib/api-response";
import { requireUser } from "@/lib/session";
import { addMySquadOutfitToCart } from "@/server/services/squad.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ code: string }> },
) {
  try {
    assertSameOrigin(request);
    const { code } = await context.params;
    const user = await requireUser(request.headers);
    const cart = await addMySquadOutfitToCart(code, user.id);
    return jsonOk(cart);
  } catch (err) {
    return handleRouteError(err);
  }
}
