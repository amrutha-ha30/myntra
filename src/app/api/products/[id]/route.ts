import { handleRouteError, jsonOk } from "@/lib/api-response";
import { getProductByIdOrSlug } from "@/server/services/catalog.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const product = await getProductByIdOrSlug(id);
    return jsonOk(product);
  } catch (err) {
    return handleRouteError(err);
  }
}
