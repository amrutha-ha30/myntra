import { handleRouteError, jsonOk } from "@/lib/api-response";
import { requireUser } from "@/lib/session";
import { getCart } from "@/server/services/cart.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await requireUser(request.headers);
    const cart = await getCart(user.id);
    return jsonOk(cart);
  } catch (err) {
    return handleRouteError(err);
  }
}
