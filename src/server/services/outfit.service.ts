import "server-only";
import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/api-response";
import {
  getEngineCatalog,
  mapProductSummary,
} from "@/server/services/catalog.service";
import {
  suggestOutfit,
  type OutfitEngineResult,
} from "@/server/domain/outfit-engine";
import type { OutfitSuggestRequest } from "@/schemas";
import { isAudienceCompatible } from "@/lib/constants";
import type { Audience, OutfitDTO, OutfitSlot, SharedOutfitDTO, ThirdSlotType } from "@/types";

const outfitInclude = {
  items: {
    include: {
      product: {
        include: { variants: true },
      },
    },
  },
  saves: {
    select: { userId: true },
  },
} as const;

const SLOT_ORDER: Record<OutfitSlot, number> = { TOP: 1, BOTTOM: 2, THIRD: 3 };

function mapOutfitDTO(
  outfit: Awaited<ReturnType<typeof loadOutfitWithInclude>>,
  viewerUserId: string | null,
): OutfitDTO {
  const orderedItems = [...outfit.items].sort(
    (a, b) => SLOT_ORDER[a.slot] - SLOT_ORDER[b.slot],
  );
  const totalPricePaise = orderedItems.reduce((sum, i) => sum + i.product.pricePaise, 0);
  const isOwner = viewerUserId !== null && outfit.ownerId === viewerUserId;
  const isSavedByMe =
    viewerUserId !== null && outfit.saves.some((s) => s.userId === viewerUserId);

  return {
    id: outfit.id,
    ownerId: outfit.ownerId,
    isOwner,
    isSavedByMe,
    saveCount: outfit.saves.length,
    title: outfit.title,
    audience: outfit.audience,
    occasion: outfit.occasion,
    budgetPaise: outfit.budgetPaise,
    thirdSlotType: outfit.thirdSlotType,
    sharingEnabled: outfit.sharingEnabled,
    shareToken: isOwner ? outfit.shareToken : null,
    styleNotes: outfit.styleNotes,
    totalPricePaise,
    items: orderedItems.map((i) => ({
      id: i.id,
      slot: i.slot,
      productId: i.productId,
      selectedVariantId: i.selectedVariantId,
      isLocked: i.isLocked,
      product: mapProductSummary(i.product),
    })),
    createdAt: outfit.createdAt.toISOString(),
    updatedAt: outfit.updatedAt.toISOString(),
  };
}

async function loadOutfitWithInclude(id: string) {
  const outfit = await prisma.outfit.findFirst({
    where: { id, deletedAt: null },
    include: outfitInclude,
  });
  if (!outfit) {
    throw new AppError("OUTFIT_NOT_FOUND", "This outfit could not be found.", 404);
  }
  return outfit;
}

async function validateOutfitItems(
  items: Array<{
    slot: OutfitSlot;
    productId: string;
    selectedVariantId?: string | null;
    isLocked?: boolean;
  }>,
  thirdSlotType: ThirdSlotType,
  audience?: Audience,
) {
  const productIds = items.map((i) => i.productId);
  const products = await prisma.product.findMany({
    where: { id: { in: productIds } },
    include: { variants: true },
  });
  const byId = new Map(products.map((p) => [p.id, p]));

  for (const item of items) {
    const product = byId.get(item.productId);
    if (!product || !product.isActive) {
      throw new AppError(
        "INVALID_PRODUCT",
        `Selected product for the ${item.slot.toLowerCase()} slot is unavailable.`,
        400,
      );
    }

    const expectedCategory =
      item.slot === "TOP" ? "TOP" : item.slot === "BOTTOM" ? "BOTTOM" : thirdSlotType;
    if (product.category !== expectedCategory) {
      throw new AppError(
        "SLOT_CATEGORY_MISMATCH",
        `"${product.name}" does not match the ${expectedCategory.toLowerCase()} slot.`,
        400,
      );
    }

    if (audience && !isAudienceCompatible(product.audience, audience)) {
      throw new AppError(
        "AUDIENCE_MISMATCH",
        `"${product.name}" is in the ${product.audience} section and does not match ${audience}.`,
        400,
      );
    }

    if (item.selectedVariantId) {
      const variant = product.variants.find((v) => v.id === item.selectedVariantId);
      if (!variant || !variant.isActive) {
        throw new AppError(
          "INVALID_VARIANT",
          `Selected size for "${product.name}" does not belong to that product or is inactive.`,
          400,
        );
      }
    }
  }
}

export async function runOutfitSuggestion(
  input: OutfitSuggestRequest,
): Promise<OutfitEngineResult> {
  const catalog = await getEngineCatalog();
  return suggestOutfit({
    catalog,
    audience: input.audience,
    occasion: input.occasion,
    budgetPaise: input.budgetPaise,
    thirdSlotType: input.thirdSlotType,
    currentItems: input.currentItems,
    excludedCombinationKeys: input.excludedCombinationKeys,
    mode: input.mode,
    preferredSizeBySlot: input.preferredSizeBySlot,
  });
}

export async function listUserOutfits(userId: string): Promise<{
  created: OutfitDTO[];
  bookmarked: OutfitDTO[];
}> {
  const [createdRows, saveRows] = await Promise.all([
    prisma.outfit.findMany({
      where: { ownerId: userId, deletedAt: null },
      include: outfitInclude,
      orderBy: [{ updatedAt: "desc" }],
    }),
    prisma.outfitSave.findMany({
      where: {
        userId,
        outfit: {
          deletedAt: null,
          ownerId: { not: userId },
          sharingEnabled: true,
        },
      },
      include: {
        outfit: {
          include: outfitInclude,
        },
      },
      orderBy: [{ createdAt: "desc" }],
    }),
  ]);

  return {
    created: createdRows.map((o) => mapOutfitDTO(o, userId)),
    bookmarked: saveRows.map((s) => mapOutfitDTO(s.outfit, userId)),
  };
}

export async function getOutfitById(id: string, viewerUserId: string): Promise<OutfitDTO> {
  const outfit = await loadOutfitWithInclude(id);
  const canRead = outfit.ownerId === viewerUserId || outfit.sharingEnabled;
  if (!canRead) {
    throw new AppError("FORBIDDEN", "You do not have access to this outfit.", 403);
  }
  return mapOutfitDTO(outfit, viewerUserId);
}

export async function createOutfit(
  userId: string,
  input: {
    title: string;
    audience?: Audience;
    occasion: "CASUAL" | "ETHNIC" | "PARTY" | "OFFICE";
    budgetPaise: number;
    thirdSlotType: ThirdSlotType;
    styleNotes: string[];
    items: Array<{
      slot: OutfitSlot;
      productId: string;
      selectedVariantId?: string | null;
      isLocked: boolean;
    }>;
  },
): Promise<OutfitDTO> {
  const targetAudience = input.audience ?? "MEN";
  await validateOutfitItems(input.items, input.thirdSlotType, targetAudience);

  const created = await prisma.$transaction(async (tx) => {
    const outfit = await tx.outfit.create({
      data: {
        ownerId: userId,
        title: input.title,
        audience: targetAudience,
        occasion: input.occasion,
        budgetPaise: input.budgetPaise,
        thirdSlotType: input.thirdSlotType,
        styleNotes: input.styleNotes,
        items: {
          create: input.items.map((item) => ({
            slot: item.slot,
            productId: item.productId,
            selectedVariantId: item.selectedVariantId ?? null,
            isLocked: item.isLocked,
          })),
        },
      },
      include: outfitInclude,
    });

    // Do NOT auto-save newly created outfits; only explicit bookmark actions
    // add an outfit to Saved Looks (OutfitSave).
    return outfit;
  });

  const reloaded = await loadOutfitWithInclude(created.id);
  return mapOutfitDTO(reloaded, userId);
}

export async function updateOutfit(
  userId: string,
  outfitId: string,
  input: {
    title?: string;
    audience?: Audience;
    occasion?: "CASUAL" | "ETHNIC" | "PARTY" | "OFFICE";
    budgetPaise?: number;
    thirdSlotType?: ThirdSlotType;
    styleNotes?: string[];
    items?: Array<{
      slot: OutfitSlot;
      productId: string;
      selectedVariantId?: string | null;
      isLocked: boolean;
    }>;
  },
): Promise<OutfitDTO> {
  const existing = await prisma.outfit.findFirst({
    where: { id: outfitId, deletedAt: null },
  });
  if (!existing) {
    throw new AppError("OUTFIT_NOT_FOUND", "This outfit could not be found.", 404);
  }
  if (existing.ownerId !== userId) {
    throw new AppError("FORBIDDEN", "You can only edit outfits that you created.", 403);
  }

  const targetThirdSlot = input.thirdSlotType ?? existing.thirdSlotType;
  const targetAudience = input.audience ?? existing.audience;
  if (input.items) {
    await validateOutfitItems(input.items, targetThirdSlot, targetAudience);
  }

  await prisma.$transaction(async (tx) => {
    await tx.outfit.update({
      where: { id: outfitId },
      data: {
        title: input.title,
        audience: input.audience,
        occasion: input.occasion,
        budgetPaise: input.budgetPaise,
        thirdSlotType: input.thirdSlotType,
        styleNotes: input.styleNotes,
      },
    });

    if (input.items) {
      await tx.outfitItem.deleteMany({ where: { outfitId } });
      await tx.outfitItem.createMany({
        data: input.items.map((item) => ({
          outfitId,
          slot: item.slot,
          productId: item.productId,
          selectedVariantId: item.selectedVariantId ?? null,
          isLocked: item.isLocked,
        })),
      });
    }
  });

  const reloaded = await loadOutfitWithInclude(outfitId);
  return mapOutfitDTO(reloaded, userId);
}

export async function deleteOutfit(userId: string, outfitId: string): Promise<{ deleted: true }> {
  const existing = await prisma.outfit.findFirst({
    where: { id: outfitId, deletedAt: null },
  });
  if (!existing) {
    throw new AppError("OUTFIT_NOT_FOUND", "This outfit could not be found.", 404);
  }
  if (existing.ownerId !== userId) {
    throw new AppError("FORBIDDEN", "You can only delete outfits that you created.", 403);
  }

  await prisma.outfit.update({
    where: { id: outfitId },
    data: {
      deletedAt: new Date(),
      sharingEnabled: false,
      shareToken: null,
    },
  });

  return { deleted: true };
}

export async function saveOutfitBookmark(
  userId: string,
  outfitId: string,
): Promise<{ saved: true; saveCount: number }> {
  const outfit = await prisma.outfit.findFirst({
    where: { id: outfitId, deletedAt: null },
  });
  if (!outfit) {
    throw new AppError("OUTFIT_NOT_FOUND", "This outfit could not be found.", 404);
  }
  if (outfit.ownerId !== userId && !outfit.sharingEnabled) {
    throw new AppError("FORBIDDEN", "Only shared outfits can be bookmarked.", 403);
  }

  // Idempotent bookmark using unique(userId, outfitId)
  await prisma.outfitSave.upsert({
    where: { userId_outfitId: { userId, outfitId } },
    create: { userId, outfitId },
    update: {},
  });

  const saveCount = await prisma.outfitSave.count({ where: { outfitId } });
  return { saved: true, saveCount };
}

export async function removeOutfitBookmark(
  userId: string,
  outfitId: string,
): Promise<{ saved: false; saveCount: number }> {
  await prisma.outfitSave.deleteMany({
    where: { userId, outfitId },
  });
  const saveCount = await prisma.outfitSave.count({ where: { outfitId } });
  return { saved: false, saveCount };
}

function generateShareToken(): string {
  return crypto.randomBytes(18).toString("base64url");
}

export async function enableOutfitSharing(
  userId: string,
  outfitId: string,
): Promise<{ sharingEnabled: true; shareToken: string }> {
  const outfit = await prisma.outfit.findFirst({
    where: { id: outfitId, deletedAt: null },
  });
  if (!outfit) {
    throw new AppError("OUTFIT_NOT_FOUND", "This outfit could not be found.", 404);
  }
  if (outfit.ownerId !== userId) {
    throw new AppError("FORBIDDEN", "Only the outfit owner can manage sharing.", 403);
  }

  // If already enabled with a token, preserve it; if re-enabling after revoke, generate a new token!
  const token = outfit.sharingEnabled && outfit.shareToken ? outfit.shareToken : generateShareToken();

  await prisma.outfit.update({
    where: { id: outfitId },
    data: {
      sharingEnabled: true,
      shareToken: token,
    },
  });

  return { sharingEnabled: true, shareToken: token };
}

export async function disableOutfitSharing(
  userId: string,
  outfitId: string,
): Promise<{ sharingEnabled: false; shareToken: null }> {
  const outfit = await prisma.outfit.findFirst({
    where: { id: outfitId, deletedAt: null },
  });
  if (!outfit) {
    throw new AppError("OUTFIT_NOT_FOUND", "This outfit could not be found.", 404);
  }
  if (outfit.ownerId !== userId) {
    throw new AppError("FORBIDDEN", "Only the outfit owner can manage sharing.", 403);
  }

  // Clear shareToken so previously revoked links stay revoked even when sharing is re-enabled.
  await prisma.outfit.update({
    where: { id: outfitId },
    data: {
      sharingEnabled: false,
      shareToken: null,
    },
  });

  return { sharingEnabled: false, shareToken: null };
}

/**
 * Explicit safe public projection for shared outfits.
 * NEVER exposes owner email, fit profile, body measurements, selected private sizes,
 * orders, sessions, or internal account records.
 */
export async function getSharedOutfitByToken(
  token: string,
  viewerUserId: string | null = null,
): Promise<SharedOutfitDTO> {
  const outfit = await prisma.outfit.findFirst({
    where: {
      shareToken: token,
      sharingEnabled: true,
      deletedAt: null,
    },
    select: {
      id: true,
      ownerId: true,
      title: true,
      audience: true,
      occasion: true,
      budgetPaise: true,
      thirdSlotType: true,
      styleNotes: true,
      updatedAt: true,
      saves: viewerUserId
        ? { where: { userId: viewerUserId }, select: { id: true } }
        : false,
      items: {
        select: {
          slot: true,
          product: {
            select: {
              id: true,
              slug: true,
              name: true,
              brand: true,
              category: true,
              audience: true,
              occasions: true,
              pricePaise: true,
              compareAtPricePaise: true,
              images: true,
              imageAlt: true,
              primaryColor: true,
              colorFamily: true,
              pattern: true,
              formality: true,
              cut: true,
              fabric: true,
              isActive: true,
              variants: {
                where: { isActive: true, stockQuantity: { gt: 0 } },
                select: { sizeLabel: true },
              },
            },
          },
        },
      },
    },
  });

  if (!outfit) {
    throw new AppError(
      "SHARED_OUTFIT_UNAVAILABLE",
      "This shared look is unavailable or sharing has been turned off.",
      404,
    );
  }

  const ordered = [...outfit.items].sort((a, b) => SLOT_ORDER[a.slot] - SLOT_ORDER[b.slot]);
  const totalPricePaise = ordered.reduce((sum, i) => sum + i.product.pricePaise, 0);

  return {
    id: outfit.id,
    title: outfit.title,
    audience: outfit.audience,
    occasion: outfit.occasion,
    budgetPaise: outfit.budgetPaise,
    thirdSlotType: outfit.thirdSlotType,
    styleNotes: outfit.styleNotes,
    totalPricePaise,
    isSavedByMe: Array.isArray(outfit.saves) && outfit.saves.length > 0,
    isOwner: viewerUserId !== null && outfit.ownerId === viewerUserId,
    items: ordered.map((i) => ({
      slot: i.slot,
      product: {
        id: i.product.id,
        slug: i.product.slug,
        name: i.product.name,
        brand: i.product.brand,
        category: i.product.category,
        audience: i.product.audience,
        occasions: i.product.occasions,
        pricePaise: i.product.pricePaise,
        compareAtPricePaise: i.product.compareAtPricePaise,
        images: i.product.images,
        imageAlt: i.product.imageAlt,
        primaryColor: i.product.primaryColor,
        colorFamily: i.product.colorFamily,
        pattern: i.product.pattern,
        formality: i.product.formality,
        cut: i.product.cut,
        fabric: i.product.fabric,
        isActive: i.product.isActive,
        inStock: i.product.isActive && i.product.variants.length > 0,
        availableSizes: i.product.variants.map((v) => v.sizeLabel),
      },
    })),
    updatedAt: outfit.updatedAt.toISOString(),
  };
}
