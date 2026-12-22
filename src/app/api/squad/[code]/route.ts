import { NextRequest } from "next/server";
import { handleRouteError, jsonOk } from "@/lib/api-response";
import { getActiveUser } from "@/lib/session";
import { getSquadRoom } from "@/server/services/squad.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function resolveBaseUrl(request: NextRequest): string {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") ?? (host?.includes("localhost") ? "http" : "https");
  if (host) return `${proto}://${host}`;
  return process.env.NEXT_PUBLIC_APP_URL ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await context.params;
    const user = await getActiveUser(request.headers);
    const room = await getSquadRoom(code, user?.id ?? null, resolveBaseUrl(request));
    return jsonOk(room);
  } catch (err) {
    return handleRouteError(err);
  }
}
