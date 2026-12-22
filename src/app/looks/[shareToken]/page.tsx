import { notFound } from "next/navigation";
import { getSharedOutfitByToken } from "@/server/services/outfit.service";
import { getActiveUser } from "@/lib/session";
import { AppError } from "@/lib/api-response";
import { SharedLookClient } from "@/components/outfits/shared-look-client";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Shared Look",
};

export default async function SharedLookPage({
  params,
}: {
  params: Promise<{ shareToken: string }>;
}) {
  const { shareToken } = await params;
  const viewer = await getActiveUser();

  let outfit;
  try {
    outfit = await getSharedOutfitByToken(shareToken, viewer?.id ?? null);
  } catch (err) {
    if (err instanceof AppError && err.status === 404) {
      notFound();
    }
    throw err;
  }

  return (
    <SharedLookClient
      outfit={outfit}
      shareToken={shareToken}
      isAuthenticated={Boolean(viewer)}
    />
  );
}
