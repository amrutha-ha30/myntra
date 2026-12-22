import { assertSameOrigin, handleRouteError, jsonOk } from "@/lib/api-response";
import { requireUser } from "@/lib/session";
import { UpdateProfileSchema } from "@/schemas";
import { updateMyProfile } from "@/server/services/profile.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireUser(request.headers);
    const body = await request.json();
    const parsed = UpdateProfileSchema.parse(body);
    const updated = await updateMyProfile(user.id, parsed);
    return jsonOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
