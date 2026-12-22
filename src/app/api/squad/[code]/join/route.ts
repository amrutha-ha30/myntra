import { NextRequest } from "next/server";
import { assertSameOrigin, handleRouteError, jsonOk } from "@/lib/api-response";
import { requireUser } from "@/lib/session";
import { JoinSquadRoomSchema } from "@/schemas/squad";
import { joinOrUpdateSquadRoom } from "@/server/services/squad.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function resolveBaseUrl(request: NextRequest): string {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") ?? (host?.includes("localhost") ? "http" : "https");
  if (host) return `${proto}://${host}`;
  return process.env.NEXT_PUBLIC_APP_URL ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ code: string }> },
) {
  try {
    assertSameOrigin(request);
    const { code } = await context.params;
    const user = await requireUser(request.headers);
    const body = await request.json();
    const parsed = JoinSquadRoomSchema.parse(body);
    const room = await joinOrUpdateSquadRoom(code, user.id, parsed, resolveBaseUrl(request));
    return jsonOk(room);
  } catch (err) {
    return handleRouteError(err);
  }
}
