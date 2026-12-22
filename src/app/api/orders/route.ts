import { handleRouteError, jsonOk } from "@/lib/api-response";
import { requireUser } from "@/lib/session";
import { listUserOrders } from "@/server/services/order.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await requireUser(request.headers);
    const orders = await listUserOrders(user.id);
    return jsonOk(orders);
  } catch (err) {
    return handleRouteError(err);
  }
}
