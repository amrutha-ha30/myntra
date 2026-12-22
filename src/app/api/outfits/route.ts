import { assertSameOrigin, handleRouteError, jsonOk } from "@/lib/api-response";
import { requireUser } from "@/lib/session";
import { CreateOutfitSchema } from "@/schemas";
import { createOutfit, listUserOutfits } from "@/server/services/outfit.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await requireUser(request.headers);
    const result = await listUserOutfits(user.id);
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireUser(request.headers);
    const body = await request.json();
    const parsed = CreateOutfitSchema.parse(body);
    const created = await createOutfit(user.id, parsed);
    return jsonOk(created, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
