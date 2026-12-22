import { redirect } from "next/navigation";
import { getActiveUser } from "@/lib/session";
import { getMe } from "@/server/services/profile.service";
import { ProfileClient } from "@/components/profile/profile-client";

export const dynamic = "force-dynamic";

export const metadata = { title: "Profile" };

export default async function ProfilePage() {
  const user = await getActiveUser();
  if (!user) {
    redirect("/sign-in?next=%2Fprofile");
  }
  const me = await getMe(user);
  return <ProfileClient initialMe={me} isGuestDemo={Boolean(user.isGuestDemo)} />;
}
