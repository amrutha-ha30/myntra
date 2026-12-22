import { assertSameOrigin, handleRouteError, jsonOk } from "@/lib/api-response";
import { requireUser } from "@/lib/session";
import { AddCartOutfitSchema } from "@/schemas";
import { addOutfitToCart } from "@/server/services/cart.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireUser(request.headers);
    const body = await request.json();
    const parsed = AddCartOutfitSchema.parse(body);
    const cart = await addOutfitToCart(user.id, parsed.items);
    return jsonOk(cart, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
