import { handleRouteError, jsonOk } from "@/lib/api-response";
import { requireUser } from "@/lib/session";
import { getOrderById } from "@/server/services/order.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireUser(request.headers);
    const { id } = await context.params;
    const order = await getOrderById(user.id, id);
    return jsonOk(order);
  } catch (err) {
    return handleRouteError(err);
  }
}
