import "server-only";
import crypto from "node:crypto";
import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/api-response";
import { isAudienceCompatible } from "@/lib/constants";
import { mapProductDetail } from "@/server/services/catalog.service";
import {
  scoreGroupHarmony,
  styleEveryone,
  type GroupHarmonyReport,
} from "@/server/domain/squad-engine";
import { addOutfitToCart, addCartItem } from "@/server/services/cart.service";
import type {
  Audience,
  ColorFamily,
  Occasion,
  OutfitSlot,
  PreferredFit,
  ProductCategory,
} from "@/types";

export interface SquadRoomItemView {
  slot: OutfitSlot;
  productId: string;
  productSlug: string;
  productName: string;
  brand: string;
  category: ProductCategory;
  audience: Audience;
  image: string;
  imageAlt: string;
  primaryColor: string;
  colorFamily: ColorFamily;
  pricePaise: number;
  isLocked: boolean;
  /** Strictly private: populated ONLY when viewer owns this participant record */
  myVariantId: string | null;
  mySizeLabel: string | null;
  inStock: boolean;
}

export interface SquadParticipantView {
  id: string;
  displayName: string;
  roleLabel: string;
  audience: Audience;
  budgetPaise: number;
  isHost: boolean;
  isMe: boolean;
  hasFitInfo: boolean;
  /** Strictly private fit fields — ALWAYS null for other participants */
  myFit: {
    preferredFit: PreferredFit;
    sizeLabel: string | null;
    heightCm: number | null;
    weightKg: number | null;
    chestCm: number | null;
    waistCm: number | null;
    hipCm: number | null;
    usualShoeSize: number | null;
  } | null;
  totalPricePaise: number;
  withinBudget: boolean;
  items: SquadRoomItemView[];
  joinedAt: string;
}

export interface SquadRoomDTO {
  id: string;
  inviteCode: string;
  name: string;
  occasion: Occasion;
  palette: ColorFamily[];
  status: "LOBBY" | "STYLED";
  version: number;
  isHost: boolean;
  myParticipantId: string | null;
  inviteUrl: string;
  qrDataUrl: string;
  participants: SquadParticipantView[];
  harmony: GroupHarmonyReport;
  updatedAt: string;
}

const roomInclude = {
  participants: {
    orderBy: [{ isHost: "desc" as const }, { joinedAt: "asc" as const }],
    include: {
      outfitItems: {
        include: {
          product: {
            include: { variants: true },
          },
          variant: true,
        },
      },
    },
  },
};

const SLOT_ORDER: Record<OutfitSlot, number> = { TOP: 1, BOTTOM: 2, THIRD: 3 };

function generateInviteCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    code += chars[bytes[i]! % chars.length];
  }
  return code;
}

async function generateUniqueInviteCode(): Promise<string> {
  for (let i = 0; i < 10; i++) {
    const code = generateInviteCode();
    const exists = await prisma.squadRoom.findUnique({
      where: { inviteCode: code },
      select: { id: true },
    });
    if (!exists) return code;
  }
  return `${generateInviteCode()}${Date.now().toString(36).slice(-2).toUpperCase()}`;
}

function buildHarmonyInput(
  room: Awaited<ReturnType<typeof loadRoomByCode>>,
) {
  return room.participants.map((p) => ({
    participantId: p.id,
    displayName: p.displayName,
    roleLabel: p.roleLabel,
    audience: p.audience,
    budgetPaise: p.budgetPaise,
    items: [...p.outfitItems]
      .sort((a, b) => SLOT_ORDER[a.slot] - SLOT_ORDER[b.slot])
      .map((item) => ({
        slot: item.slot,
        productId: item.productId,
        productName: item.product.name,
        brand: item.product.brand,
        category: item.product.category,
        colorFamily: item.product.colorFamily,
        primaryColor: item.product.primaryColor,
        pattern: item.product.pattern,
        formality: item.product.formality,
        pricePaise: item.product.pricePaise,
        variantId: item.variantId,
        isLocked: item.isLocked,
      })),
  }));
}

async function loadRoomByCode(code: string) {
  const normalized = code.trim().toUpperCase();
  const room = await prisma.squadRoom.findUnique({
    where: { inviteCode: normalized },
    include: roomInclude,
  });
  if (!room) {
    throw new AppError("ROOM_NOT_FOUND", "Squad Room not found. Check your invite code or link.", 404);
  }
  return room;
}

async function mapRoomDTO(
  room: Awaited<ReturnType<typeof loadRoomByCode>>,
  viewerUserId: string | null,
  baseUrl: string,
): Promise<SquadRoomDTO> {
  const harmony = scoreGroupHarmony(buildHarmonyInput(room), room.palette);
  const inviteUrl = `${baseUrl.replace(/\/$/, "")}/squad/${room.inviteCode}`;
  const qrDataUrl = await QRCode.toDataURL(inviteUrl, {
    width: 260,
    margin: 2,
    color: { dark: "#171717", light: "#FFFFFF" },
  });

  const me = viewerUserId
    ? room.participants.find((p) => p.userId === viewerUserId) ?? null
    : null;

  const participants: SquadParticipantView[] = room.participants.map((p) => {
    const isMe = Boolean(viewerUserId && p.userId === viewerUserId);
    const orderedItems = [...p.outfitItems].sort((a, b) => SLOT_ORDER[a.slot] - SLOT_ORDER[b.slot]);
    const totalPricePaise = orderedItems.reduce((s, i) => s + i.product.pricePaise, 0);
    const hasFitInfo = Boolean(
      p.sizeLabel ||
        p.heightCm != null ||
        p.weightKg != null ||
        p.chestCm != null ||
        p.waistCm != null ||
        p.hipCm != null ||
        p.usualShoeSize != null,
    );

    return {
      id: p.id,
      displayName: p.displayName,
      roleLabel: p.roleLabel,
      audience: p.audience,
      budgetPaise: p.budgetPaise,
      isHost: p.isHost,
      isMe,
      hasFitInfo,
      // Strict privacy boundary: NEVER expose sizes or body measurements to other devices.
      myFit: isMe
        ? {
            preferredFit: p.preferredFit,
            sizeLabel: p.sizeLabel,
            heightCm: p.heightCm,
            weightKg: p.weightKg,
            chestCm: p.chestCm,
            waistCm: p.waistCm,
            hipCm: p.hipCm,
            usualShoeSize: p.usualShoeSize,
          }
        : null,
      totalPricePaise,
      withinBudget: totalPricePaise <= p.budgetPaise,
      items: orderedItems.map((i) => ({
        slot: i.slot,
        productId: i.productId,
        productSlug: i.product.slug,
        productName: i.product.name,
        brand: i.product.brand,
        category: i.product.category,
        audience: i.product.audience,
        image: i.product.images[0] ?? "/products/placeholder.svg",
        imageAlt: i.product.imageAlt,
        primaryColor: i.product.primaryColor,
        colorFamily: i.product.colorFamily,
        pricePaise: i.product.pricePaise,
        isLocked: i.isLocked,
        myVariantId: isMe ? i.variantId : null,
        mySizeLabel: isMe ? (i.variant?.sizeLabel ?? null) : null,
        inStock: i.product.isActive && i.product.variants.some((v) => v.isActive && v.stockQuantity > 0),
      })),
      joinedAt: p.joinedAt.toISOString(),
    };
  });

  return {
    id: room.id,
    inviteCode: room.inviteCode,
    name: room.name,
    occasion: room.occasion,
    palette: room.palette,
    status: room.status,
    version: room.version,
    isHost: Boolean(viewerUserId && room.hostUserId === viewerUserId),
    myParticipantId: me?.id ?? null,
    inviteUrl,
    qrDataUrl,
    participants,
    harmony,
    updatedAt: room.updatedAt.toISOString(),
  };
}

export async function createSquadRoom(
  hostUserId: string,
  input: {
    name: string;
    occasion: Occasion;
    palette: ColorFamily[];
    hostName: string;
    hostRole: string;
    audience: Audience;
    budgetPaise: number;
    preferredFit: PreferredFit;
    sizeLabel?: string | null;
    heightCm?: number | null;
    weightKg?: number | null;
    chestCm?: number | null;
    waistCm?: number | null;
    hipCm?: number | null;
    usualShoeSize?: number | null;
  },
  baseUrl: string,
): Promise<SquadRoomDTO> {
  const inviteCode = await generateUniqueInviteCode();
  await prisma.squadRoom.create({
    data: {
      inviteCode,
      name: input.name,
      occasion: input.occasion,
      palette: input.palette,
      hostUserId,
      status: "LOBBY",
      version: 1,
      participants: {
        create: {
          userId: hostUserId,
          displayName: input.hostName,
          roleLabel: input.hostRole,
          audience: input.audience,
          budgetPaise: input.budgetPaise,
          preferredFit: input.preferredFit,
          sizeLabel: input.sizeLabel || null,
          heightCm: input.heightCm ?? null,
          weightKg: input.weightKg ?? null,
          chestCm: input.chestCm ?? null,
          waistCm: input.waistCm ?? null,
          hipCm: input.hipCm ?? null,
          usualShoeSize: input.usualShoeSize ?? null,
          isHost: true,
        },
      },
    },
  });

  const loaded = await loadRoomByCode(inviteCode);
  return mapRoomDTO(loaded, hostUserId, baseUrl);
}

export async function getSquadRoom(
  code: string,
  viewerUserId: string | null,
  baseUrl: string,
): Promise<SquadRoomDTO> {
  const loaded = await loadRoomByCode(code);
  return mapRoomDTO(loaded, viewerUserId, baseUrl);
}

export async function listMySquadRooms(userId: string) {
  const rooms = await prisma.squadRoom.findMany({
    where: {
      OR: [
        { hostUserId: userId },
        { participants: { some: { userId } } },
      ],
    },
    include: {
      _count: { select: { participants: true } },
    },
    orderBy: { updatedAt: "desc" },
    take: 20,
  });

  return rooms.map((r) => ({
    id: r.id,
    inviteCode: r.inviteCode,
    name: r.name,
    occasion: r.occasion,
    palette: r.palette,
    status: r.status,
    harmonyScore: r.harmonyScore,
    participantCount: r._count.participants,
    isHost: r.hostUserId === userId,
    updatedAt: r.updatedAt.toISOString(),
  }));
}

export async function joinOrUpdateSquadRoom(
  code: string,
  userId: string,
  input: {
    displayName: string;
    roleLabel: string;
    audience: Audience;
    budgetPaise: number;
    preferredFit: PreferredFit;
    sizeLabel?: string | null;
    heightCm?: number | null;
    weightKg?: number | null;
    chestCm?: number | null;
    waistCm?: number | null;
    hipCm?: number | null;
    usualShoeSize?: number | null;
  },
  baseUrl: string,
): Promise<SquadRoomDTO> {
  const room = await loadRoomByCode(code);

  await prisma.$transaction(async (tx) => {
    await tx.squadParticipant.upsert({
      where: { roomId_userId: { roomId: room.id, userId } },
      create: {
        roomId: room.id,
        userId,
        displayName: input.displayName,
        roleLabel: input.roleLabel,
        audience: input.audience,
        budgetPaise: input.budgetPaise,
        preferredFit: input.preferredFit,
        sizeLabel: input.sizeLabel || null,
        heightCm: input.heightCm ?? null,
        weightKg: input.weightKg ?? null,
        chestCm: input.chestCm ?? null,
        waistCm: input.waistCm ?? null,
        hipCm: input.hipCm ?? null,
        usualShoeSize: input.usualShoeSize ?? null,
        isHost: room.hostUserId === userId,
      },
      update: {
        displayName: input.displayName,
        roleLabel: input.roleLabel,
        audience: input.audience,
        budgetPaise: input.budgetPaise,
        preferredFit: input.preferredFit,
        sizeLabel: input.sizeLabel || null,
        heightCm: input.heightCm ?? null,
        weightKg: input.weightKg ?? null,
        chestCm: input.chestCm ?? null,
        waistCm: input.waistCm ?? null,
        hipCm: input.hipCm ?? null,
        usualShoeSize: input.usualShoeSize ?? null,
      },
    });

    await tx.squadRoom.update({
      where: { id: room.id },
      data: { version: { increment: 1 } },
    });
  });

  const updated = await loadRoomByCode(code);
  return mapRoomDTO(updated, userId, baseUrl);
}

export async function runStyleEveryone(
  code: string,
  callerUserId: string,
  baseUrl: string,
): Promise<SquadRoomDTO> {
  const room = await loadRoomByCode(code);
  if (room.hostUserId !== callerUserId) {
    throw new AppError("FORBIDDEN", "Only the room host can run Style Everyone.", 403);
  }
  if (room.participants.length === 0) {
    throw new AppError("EMPTY_ROOM", "Wait for at least one participant before styling.", 400);
  }

  const dbProducts = await prisma.product.findMany({
    where: { isActive: true },
    include: {
      variants: true,
      sizeChart: { include: { rows: true } },
    },
    orderBy: [{ sortRank: "asc" }, { id: "asc" }],
  });
  const catalog = dbProducts.map(mapProductDetail);

  const styled = styleEveryone({
    participants: room.participants.map((p) => ({
      id: p.id,
      displayName: p.displayName,
      audience: p.audience,
      budgetPaise: p.budgetPaise,
      fit: {
        preferredFit: p.preferredFit,
        sizeLabel: p.sizeLabel,
        heightCm: p.heightCm,
        weightKg: p.weightKg,
        chestCm: p.chestCm,
        waistCm: p.waistCm,
        hipCm: p.hipCm,
        usualShoeSize: p.usualShoeSize,
      },
      lockedItems: p.outfitItems
        .filter((i) => i.isLocked)
        .map((i) => ({ slot: i.slot, productId: i.productId, variantId: i.variantId })),
    })),
    palette: room.palette,
    occasion: room.occasion,
    catalog,
  });

  await prisma.$transaction(async (tx) => {
    for (const sel of styled) {
      if (sel.items.length === 0) continue;
      for (const item of sel.items) {
        await tx.squadOutfitItem.upsert({
          where: {
            participantId_slot: {
              participantId: sel.participantId,
              slot: item.slot,
            },
          },
          create: {
            participantId: sel.participantId,
            slot: item.slot,
            productId: item.productId,
            variantId: item.variantId,
            isLocked: item.isLocked,
          },
          update: {
            productId: item.productId,
            variantId: item.variantId,
            isLocked: item.isLocked,
          },
        });
      }
    }

    await tx.squadRoom.update({
      where: { id: room.id },
      data: {
        status: "STYLED",
        version: { increment: 1 },
      },
    });
  });

  const reloaded = await loadRoomByCode(code);
  const harmony = scoreGroupHarmony(buildHarmonyInput(reloaded), reloaded.palette);
  await prisma.squadRoom.update({
    where: { id: reloaded.id },
    data: { harmonyScore: harmony.overallScore },
  });

  const finalRoom = await loadRoomByCode(code);
  return mapRoomDTO(finalRoom, callerUserId, baseUrl);
}

export async function swapParticipantItem(
  code: string,
  userId: string,
  input: {
    slot: OutfitSlot;
    productId: string;
    variantId?: string | null;
    isLocked?: boolean;
  },
  baseUrl: string,
): Promise<SquadRoomDTO> {
  const room = await loadRoomByCode(code);
  const me = room.participants.find((p) => p.userId === userId);
  if (!me) {
    throw new AppError("NOT_IN_ROOM", "Join this Squad Room first to swap items.", 403);
  }

  const product = await prisma.product.findFirst({
    where: { id: input.productId, isActive: true },
    include: { variants: true },
  });
  if (!product) {
    throw new AppError("PRODUCT_NOT_FOUND", "Selected product is unavailable.", 404);
  }

  if (!isAudienceCompatible(product.audience, me.audience)) {
    throw new AppError(
      "AUDIENCE_MISMATCH",
      `"${product.name}" is in ${product.audience}, not compatible with ${me.audience}.`,
      400,
    );
  }

  const expectedMatches =
    input.slot === "TOP"
      ? product.category === "TOP"
      : input.slot === "BOTTOM"
        ? product.category === "BOTTOM"
        : product.category === "FOOTWEAR" || product.category === "ACCESSORY";
  if (!expectedMatches) {
    throw new AppError("SLOT_CATEGORY_MISMATCH", `"${product.name}" does not fit the ${input.slot} slot.`, 400);
  }

  const inStock = product.variants.filter((v) => v.isActive && v.stockQuantity > 0);
  if (inStock.length === 0) {
    throw new AppError("OUT_OF_STOCK", `"${product.name}" is currently out of stock.`, 409);
  }

  let resolvedVariantId: string | null = null;
  if (input.variantId) {
    const match = inStock.find((v) => v.id === input.variantId);
    if (!match) {
      throw new AppError("VARIANT_UNAVAILABLE", "Selected size is out of stock.", 409);
    }
    resolvedVariantId = match.id;
  } else if (me.sizeLabel) {
    resolvedVariantId =
      inStock.find((v) => v.sizeLabel.toUpperCase() === me.sizeLabel!.toUpperCase())?.id ??
      inStock[0]!.id;
  } else {
    resolvedVariantId =
      inStock.find((v) => v.sizeLabel === "ONE_SIZE")?.id ?? inStock[0]!.id;
  }

  await prisma.$transaction(async (tx) => {
    await tx.squadOutfitItem.upsert({
      where: { participantId_slot: { participantId: me.id, slot: input.slot } },
      create: {
        participantId: me.id,
        slot: input.slot,
        productId: product.id,
        variantId: resolvedVariantId,
        isLocked: input.isLocked ?? false,
      },
      update: {
        productId: product.id,
        variantId: resolvedVariantId,
        ...(input.isLocked !== undefined ? { isLocked: input.isLocked } : {}),
      },
    });

    await tx.squadRoom.update({
      where: { id: room.id },
      data: { version: { increment: 1 } },
    });
  });

  const reloaded = await loadRoomByCode(code);
  const harmony = scoreGroupHarmony(buildHarmonyInput(reloaded), reloaded.palette);
  await prisma.squadRoom.update({
    where: { id: reloaded.id },
    data: { harmonyScore: harmony.overallScore },
  });

  const finalRoom = await loadRoomByCode(code);
  return mapRoomDTO(finalRoom, userId, baseUrl);
}

export async function addMySquadOutfitToCart(code: string, userId: string) {
  const room = await loadRoomByCode(code);
  const me = room.participants.find((p) => p.userId === userId);
  if (!me) {
    throw new AppError("NOT_IN_ROOM", "Join this Squad Room first.", 403);
  }
  if (me.outfitItems.length === 0) {
    throw new AppError("NO_OUTFIT", "Your outfit has not been styled yet.", 400);
  }

  const ready = me.outfitItems.filter((i) => i.variantId !== null);
  if (ready.length === 3) {
    return addOutfitToCart(
      userId,
      ready.map((i) => ({ slot: i.slot, variantId: i.variantId!, quantity: 1 })),
    );
  }

  let cart = null;
  for (const item of ready) {
    cart = await addCartItem(userId, item.variantId!, 1);
  }
  if (!cart) {
    throw new AppError("NO_VARIANTS", "Select an available size for your outfit items first.", 400);
  }
  return cart;
}
