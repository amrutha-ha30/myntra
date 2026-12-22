import { assertSameOrigin, handleRouteError, jsonOk } from "@/lib/api-response";
import { requireUser } from "@/lib/session";
import { CheckoutRequestSchema } from "@/schemas";
import { performMockCheckout } from "@/server/services/checkout.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireUser(request.headers);
    const body = await request.json();
    const parsed = CheckoutRequestSchema.parse(body);
    const result = await performMockCheckout(user.id, parsed);
    return jsonOk(result, result.idempotentReplay ? 200 : 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
