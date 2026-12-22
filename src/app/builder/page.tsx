import { Suspense } from "react";
import { OutfitBuilder } from "@/components/outfits/outfit-builder";
import { getAllCatalogProductsForBuilder } from "@/server/services/catalog.service";
import { getOutfitById } from "@/server/services/outfit.service";
import { getActiveUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import type { FitProfileDTO, ProductSummaryDTO } from "@/types";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Outfit Builder",
};

export default async function BuilderPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const outfitId = typeof sp.outfitId === "string" ? sp.outfitId : null;

  const user = await getActiveUser();
  let catalog: ProductSummaryDTO[] = [];
  let initialFitProfile: FitProfileDTO | null = null;
  let editingOutfit = null;

  try {
    catalog = await getAllCatalogProductsForBuilder();

    if (user) {
      const fp = await prisma.fitProfile.findUnique({ where: { userId: user.id } });
      if (fp) {
        initialFitProfile = {
          heightCm: fp.heightCm,
          weightKg: fp.weightKg,
          preferredFit: fp.preferredFit,
          audience: fp.audience,
          chestCm: fp.chestCm,
          waistCm: fp.waistCm,
          hipCm: fp.hipCm,
          usualShoeSize: fp.usualShoeSize,
        };
      }

      if (outfitId) {
        const fetched = await getOutfitById(outfitId, user.id);
        if (fetched.isOwner) {
          editingOutfit = {
            id: fetched.id,
            title: fetched.title,
            audience: fetched.audience,
            occasion: fetched.occasion,
            budgetPaise: fetched.budgetPaise,
            thirdSlotType: fetched.thirdSlotType,
            styleNotes: fetched.styleNotes,
            items: fetched.items.map((i) => ({
              slot: i.slot,
              productId: i.productId,
              selectedVariantId: i.selectedVariantId,
              isLocked: i.isLocked,
            })),
          };
        }
      }
    }
  } catch {
    // Allow graceful fallback if DB is unreachable
  }

  return (
    <Suspense fallback={<div className="text-sm text-[var(--ft-ink-muted)]">Loading builder...</div>}>
      <OutfitBuilder
        catalog={catalog}
        initialFitProfile={initialFitProfile}
        isAuthenticated={Boolean(user)}
        editingOutfit={editingOutfit}
      />
    </Suspense>
  );
}
