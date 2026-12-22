import { getActiveUser } from "@/lib/session";
import { listMySquadRooms } from "@/server/services/squad.service";
import { SquadHomeClient } from "@/components/squad/squad-home-client";

export const dynamic = "force-dynamic";

export default async function SquadPage() {
  const user = await getActiveUser();
  let initialRooms: Awaited<ReturnType<typeof listMySquadRooms>> = [];
  if (user) {
    try {
      initialRooms = await listMySquadRooms(user.id);
    } catch {
      initialRooms = [];
    }
  }
  return <SquadHomeClient initialRooms={initialRooms} />;
}
