import { assertSameOrigin, handleRouteError, jsonOk } from "@/lib/api-response";
import { requireUser } from "@/lib/session";
import { FitFeedbackSchema } from "@/schemas";
import { upsertOrderItemFeedback } from "@/server/services/order.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const user = await requireUser(request.headers);
    const { id } = await context.params;
    const body = await request.json();
    const parsed = FitFeedbackSchema.parse(body);
    const feedback = await upsertOrderItemFeedback(user.id, id, parsed);
    return jsonOk(feedback);
  } catch (err) {
    return handleRouteError(err);
  }
}
