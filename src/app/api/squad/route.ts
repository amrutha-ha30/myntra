import { NextRequest } from "next/server";
import { assertSameOrigin, handleRouteError, jsonOk } from "@/lib/api-response";
import { requireUser } from "@/lib/session";
import { CreateSquadRoomSchema } from "@/schemas/squad";
import { createSquadRoom, listMySquadRooms } from "@/server/services/squad.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function resolveBaseUrl(request: NextRequest): string {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") ?? (host?.includes("localhost") ? "http" : "https");
  if (host) return `${proto}://${host}`;
  return process.env.NEXT_PUBLIC_APP_URL ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
}

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser(request.headers);
    const rooms = await listMySquadRooms(user.id);
    return jsonOk(rooms);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const user = await requireUser(request.headers);
    const body = await request.json();
    const parsed = CreateSquadRoomSchema.parse(body);
    const room = await createSquadRoom(user.id, parsed, resolveBaseUrl(request));
    return jsonOk(room, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
