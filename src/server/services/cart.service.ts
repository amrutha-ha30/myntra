import "server-only";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/api-response";
import { FREE_SHIPPING_PAISE, MAX_CART_LINE_QUANTITY } from "@/lib/constants";
import type { CartDTO, CartItemDTO } from "@/types";

async function ensureCart(userId: string) {
  return prisma.cart.upsert({
    where: { userId },
    create: { userId, version: 1 },
    update: {},
  });
}

function mapCart(
  cart: {
    id: string;
    version: number;
    updatedAt: Date;
    items: Array<{
      id: string;
      variantId: string;
      quantity: number;
      variant: {
        id: string;
        sizeLabel: string;
        stockQuantity: number;
        isActive: boolean;
        product: {
          id: string;
          slug: string;
          name: string;
          brand: string;
          category: CartItemDTO["category"];
          audience: CartItemDTO["audience"];
          pricePaise: number;
          images: string[];
          imageAlt: string;
          isActive: boolean;
        };
      };
    }>;
  },
): CartDTO {
  let subtotalPaise = 0;
  let itemCount = 0;
  let hasIssues = false;

  const items: CartItemDTO[] = cart.items.map((line) => {
    const v = line.variant;
    const p = v.product;
    let warning: string | null = null;
    let isAvailable = true;

    if (!p.isActive || !v.isActive) {
      warning = "This item or size is no longer available.";
      isAvailable = false;
      hasIssues = true;
    } else if (v.stockQuantity <= 0) {
      warning = "Currently out of stock. Remove or replace before checkout.";
      isAvailable = false;
      hasIssues = true;
    } else if (line.quantity > v.stockQuantity) {
      warning = `Only ${v.stockQuantity} left in stock. Adjust quantity before checkout.`;
      isAvailable = false;
      hasIssues = true;
    }

    const lineTotalPaise = p.pricePaise * line.quantity;
    subtotalPaise += lineTotalPaise;
    itemCount += line.quantity;

    return {
      id: line.id,
      variantId: line.variantId,
      productId: p.id,
      productSlug: p.slug,
      productName: p.name,
      brand: p.brand,
      category: p.category,
      audience: p.audience,
      image: p.images[0] ?? "/products/placeholder.svg",
      imageAlt: p.imageAlt,
      sizeLabel: v.sizeLabel,
      unitPricePaise: p.pricePaise,
      quantity: line.quantity,
      lineTotalPaise,
      stockQuantity: v.stockQuantity,
      isAvailable,
      warning,
    };
  });

  const shippingPaise = FREE_SHIPPING_PAISE;
  return {
    id: cart.id,
    version: cart.version,
    items,
    itemCount,
    subtotalPaise,
    shippingPaise,
    totalPaise: subtotalPaise + shippingPaise,
    hasIssues,
    updatedAt: cart.updatedAt.toISOString(),
  };
}

export async function getCart(userId: string): Promise<CartDTO> {
  await ensureCart(userId);
  const cart = await prisma.cart.findUniqueOrThrow({
    where: { userId },
    include: {
      items: {
        include: {
          variant: {
            include: { product: true },
          },
        },
        orderBy: [{ createdAt: "asc" }],
      },
    },
  });
  return mapCart(cart);
}

export async function addCartItem(
  userId: string,
  variantId: string,
  quantity: number,
): Promise<CartDTO> {
  if (quantity < 1 || quantity > MAX_CART_LINE_QUANTITY) {
    throw new AppError(
      "INVALID_QUANTITY",
      `Quantity must be between 1 and ${MAX_CART_LINE_QUANTITY}.`,
      400,
    );
  }

  const variant = await prisma.productVariant.findUnique({
    where: { id: variantId },
    include: { product: true },
  });

  if (!variant || !variant.isActive || !variant.product.isActive) {
    throw new AppError("VARIANT_UNAVAILABLE", "This size is no longer available.", 404);
  }

  if (variant.stockQuantity <= 0) {
    throw new AppError(
      "OUT_OF_STOCK",
      `${variant.product.name} (${variant.sizeLabel}) is out of stock.`,
      409,
    );
  }

  await prisma.$transaction(async (tx) => {
    const cart = await tx.cart.upsert({
      where: { userId },
      create: { userId, version: 1 },
      update: {},
    });

    const existing = await tx.cartItem.findUnique({
      where: { cartId_variantId: { cartId: cart.id, variantId } },
    });

    const nextQuantity = (existing?.quantity ?? 0) + quantity;
    if (nextQuantity > MAX_CART_LINE_QUANTITY) {
      throw new AppError(
        "QUANTITY_LIMIT_EXCEEDED",
        `You can add at most ${MAX_CART_LINE_QUANTITY} of the same size per order.`,
        400,
      );
    }
    if (nextQuantity > variant.stockQuantity) {
      throw new AppError(
        "INSUFFICIENT_STOCK",
        `Only ${variant.stockQuantity} unit${variant.stockQuantity === 1 ? "" : "s"} available for ${variant.product.name} (${variant.sizeLabel}).`,
        409,
      );
    }

    if (existing) {
      await tx.cartItem.update({
        where: { id: existing.id },
        data: { quantity: nextQuantity },
      });
    } else {
      await tx.cartItem.create({
        data: { cartId: cart.id, variantId, quantity: nextQuantity },
      });
    }

    await tx.cart.update({
      where: { id: cart.id },
      data: { version: { increment: 1 } },
    });
  });

  return getCart(userId);
}

/**
 * Atomic batch addition for a complete 3-piece outfit.
 * If ANY item is invalid, inactive, or out of stock, the whole transaction rolls back
 * so the cart is never partially populated.
 */
export async function addOutfitToCart(
  userId: string,
  items: Array<{ slot: "TOP" | "BOTTOM" | "THIRD"; variantId: string; quantity: number }>,
): Promise<CartDTO> {
  if (items.length !== 3) {
    throw new AppError(
      "INCOMPLETE_OUTFIT",
      "Complete all three slots with selected sizes before adding the outfit to your cart.",
      400,
    );
  }

  await prisma.$transaction(async (tx) => {
    const cart = await tx.cart.upsert({
      where: { userId },
      create: { userId, version: 1 },
      update: {},
    });

    // Merge duplicates if two slots somehow pointed to the same variantId
    const requestedByVariant = new Map<string, number>();
    for (const item of items) {
      requestedByVariant.set(
        item.variantId,
        (requestedByVariant.get(item.variantId) ?? 0) + item.quantity,
      );
    }

    const variantIds = Array.from(requestedByVariant.keys());
    const variants = await tx.productVariant.findMany({
      where: { id: { in: variantIds } },
      include: { product: true },
    });
    const byId = new Map(variants.map((v) => [v.id, v]));

    // Validate every item before writing anything
    for (const item of items) {
      const variant = byId.get(item.variantId);
      if (!variant || !variant.isActive || !variant.product.isActive) {
        throw new AppError(
          "INVALID_OUTFIT_ITEM",
          `The selected ${item.slot.toLowerCase()} size is unavailable. No items were added to your cart.`,
          400,
        );
      }
      const existing = await tx.cartItem.findUnique({
        where: { cartId_variantId: { cartId: cart.id, variantId: variant.id } },
      });
      const addedQty = requestedByVariant.get(variant.id) ?? 0;
      const nextQty = (existing?.quantity ?? 0) + addedQty;

      if (variant.stockQuantity <= 0 || nextQty > variant.stockQuantity) {
        throw new AppError(
          "OUT_OF_STOCK",
          `"${variant.product.name}" (${variant.sizeLabel}) only has ${variant.stockQuantity} in stock. No items were added to your cart.`,
          409,
        );
      }
      if (nextQty > MAX_CART_LINE_QUANTITY) {
        throw new AppError(
          "QUANTITY_LIMIT_EXCEEDED",
          `"${variant.product.name}" (${variant.sizeLabel}) exceeds the maximum quantity of ${MAX_CART_LINE_QUANTITY}. No items were added to your cart.`,
          400,
        );
      }
    }

    for (const [variantId, addedQty] of requestedByVariant.entries()) {
      const existing = await tx.cartItem.findUnique({
        where: { cartId_variantId: { cartId: cart.id, variantId } },
      });
      if (existing) {
        await tx.cartItem.update({
          where: { id: existing.id },
          data: { quantity: existing.quantity + addedQty },
        });
      } else {
        await tx.cartItem.create({
          data: { cartId: cart.id, variantId, quantity: addedQty },
        });
      }
    }

    await tx.cart.update({
      where: { id: cart.id },
      data: { version: { increment: 1 } },
    });
  });

  return getCart(userId);
}

export async function updateCartItemQuantity(
  userId: string,
  cartItemId: string,
  quantity: number,
): Promise<CartDTO> {
  if (quantity < 1 || quantity > MAX_CART_LINE_QUANTITY) {
    throw new AppError(
      "INVALID_QUANTITY",
      `Quantity must be between 1 and ${MAX_CART_LINE_QUANTITY}.`,
      400,
    );
  }

  await prisma.$transaction(async (tx) => {
    const item = await tx.cartItem.findFirst({
      where: { id: cartItemId, cart: { userId } },
      include: { variant: { include: { product: true } } },
    });
    if (!item) {
      throw new AppError("CART_ITEM_NOT_FOUND", "Cart item not found.", 404);
    }
    if (!item.variant.isActive || !item.variant.product.isActive) {
      throw new AppError("VARIANT_UNAVAILABLE", "This item is no longer available.", 409);
    }
    if (quantity > item.variant.stockQuantity) {
      throw new AppError(
        "INSUFFICIENT_STOCK",
        `Only ${item.variant.stockQuantity} unit${item.variant.stockQuantity === 1 ? "" : "s"} available.`,
        409,
      );
    }

    await tx.cartItem.update({
      where: { id: item.id },
      data: { quantity },
    });
    await tx.cart.update({
      where: { id: item.cartId },
      data: { version: { increment: 1 } },
    });
  });

  return getCart(userId);
}

export async function removeCartItem(
  userId: string,
  cartItemId: string,
): Promise<CartDTO> {
  await prisma.$transaction(async (tx) => {
    const item = await tx.cartItem.findFirst({
      where: { id: cartItemId, cart: { userId } },
    });
    if (!item) {
      throw new AppError("CART_ITEM_NOT_FOUND", "Cart item not found.", 404);
    }
    await tx.cartItem.delete({ where: { id: item.id } });
    await tx.cart.update({
      where: { id: item.cartId },
      data: { version: { increment: 1 } },
    });
  });

  return getCart(userId);
}
