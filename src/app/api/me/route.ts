import { handleRouteError, jsonOk } from "@/lib/api-response";
import { requireUser } from "@/lib/session";
import { getMe } from "@/server/services/profile.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await requireUser(request.headers);
    const me = await getMe(user);
    return jsonOk(me);
  } catch (err) {
    return handleRouteError(err);
  }
}
