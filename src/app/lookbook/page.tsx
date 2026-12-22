import { redirect } from "next/navigation";
import { getActiveUser } from "@/lib/session";
import { listUserOutfits } from "@/server/services/outfit.service";
import { LookbookClient } from "@/components/outfits/lookbook-client";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "My Looks",
};

export default async function LookbookPage() {
  const user = await getActiveUser();
  if (!user) {
    redirect("/sign-in?next=%2Flookbook");
  }

  const data = await listUserOutfits(user.id);
  return <LookbookClient initialData={data} />;
}
