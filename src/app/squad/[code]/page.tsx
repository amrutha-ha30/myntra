import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getActiveUser } from "@/lib/session";
import { getAllCatalogProductsForBuilder } from "@/server/services/catalog.service";
import { getSquadRoom } from "@/server/services/squad.service";
import { SquadRoomClient } from "@/components/squad/squad-room-client";

export const dynamic = "force-dynamic";

export default async function SquadRoomPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const hdrs = await headers();
  const host = hdrs.get("x-forwarded-host") ?? hdrs.get("host");
  const proto = hdrs.get("x-forwarded-proto") ?? (host?.includes("localhost") ? "http" : "https");
  const baseUrl = host
    ? `${proto}://${host}`
    : (process.env.NEXT_PUBLIC_APP_URL ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3000");

  const user = await getActiveUser(hdrs);

  let room;
  try {
    room = await getSquadRoom(code, user?.id ?? null, baseUrl);
  } catch {
    notFound();
  }

  const catalog = await getAllCatalogProductsForBuilder();
  return <SquadRoomClient initialRoom={room} catalog={catalog} />;
}
