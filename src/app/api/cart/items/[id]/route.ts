import { assertSameOrigin, handleRouteError, jsonOk } from "@/lib/api-response";
import { requireUser } from "@/lib/session";
import { UpdateCartItemSchema } from "@/schemas";
import { removeCartItem, updateCartItemQuantity } from "@/server/services/cart.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const user = await requireUser(request.headers);
    const { id } = await context.params;
    const body = await request.json();
    const parsed = UpdateCartItemSchema.parse(body);
    const cart = await updateCartItemQuantity(user.id, id, parsed.quantity);
    return jsonOk(cart);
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
    const cart = await removeCartItem(user.id, id);
    return jsonOk(cart);
  } catch (err) {
    return handleRouteError(err);
  }
}
