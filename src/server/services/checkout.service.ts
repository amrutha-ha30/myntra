import "server-only";
import crypto from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/api-response";
import { FREE_SHIPPING_PAISE } from "@/lib/constants";
import type { CheckoutRequest } from "@/schemas";
import type { OrderDTO } from "@/types";
import { getOrderById } from "@/server/services/order.service";

function computeFingerprint(input: CheckoutRequest): string {
  const canonical = JSON.stringify({
    expectedCartVersion: input.expectedCartVersion,
    expectedTotalPaise: input.expectedTotalPaise,
    shippingName: input.shippingName.trim(),
    shippingCity: input.shippingCity.trim(),
    shippingNote: (input.shippingNote ?? "").trim(),
  });
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

function generateOrderNumber(): string {
  const now = new Date();
  const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `FT-${ymd}-${rand}`;
}

function isRetryableTransactionError(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    return err.code === "P2034"; // write conflict / deadlock
  }
  return false;
}

function isUniqueConstraintError(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    return err.code === "P2002";
  }
  return false;
}

export async function performMockCheckout(
  userId: string,
  input: CheckoutRequest,
): Promise<{ order: OrderDTO; idempotentReplay: boolean }> {
  const fingerprint = computeFingerprint(input);

  // Fast-path idempotency check (works even after the cart was cleared by the first success!)
  const existingAttempt = await prisma.checkoutAttempt.findUnique({
    where: {
      userId_idempotencyKey: {
        userId,
        idempotencyKey: input.idempotencyKey,
      },
    },
  });

  if (existingAttempt) {
    if (existingAttempt.requestFingerprint !== fingerprint) {
      throw new AppError(
        "IDEMPOTENCY_KEY_CONFLICT",
        "This checkout key was already used for a different request.",
        409,
      );
    }
    if (existingAttempt.orderId) {
      const existingOrder = await getOrderById(userId, existingAttempt.orderId);
      return { order: existingOrder, idempotentReplay: true };
    }
  }

  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const result = await prisma.$transaction(
        async (tx) => {
          // 1. Reserve the idempotency row inside the transaction so concurrent duplicates collide on unique(userId, idempotencyKey).
          const attemptRow = await tx.checkoutAttempt.create({
            data: {
              userId,
              idempotencyKey: input.idempotencyKey,
              requestFingerprint: fingerprint,
            },
          });

          // 2. Load authoritative cart state
          const cart = await tx.cart.findUnique({
            where: { userId },
            include: {
              items: {
                include: {
                  variant: {
                    include: { product: true },
                  },
                },
                orderBy: [{ variantId: "asc" }], // Stable order prevents deadlocks!
              },
            },
          });

          if (!cart || cart.items.length === 0) {
            throw new AppError("EMPTY_CART", "Your cart is empty. Add items before checking out.", 400);
          }

          if (cart.version !== input.expectedCartVersion) {
            throw new AppError(
              "CART_VERSION_CONFLICT",
              "Your cart changed in another tab or window. Please review the updated items and total.",
              409,
            );
          }

          // 3. Validate stock & atomically decrement in deterministic variantId order
          const sortedItems = [...cart.items].sort((a, b) =>
            a.variantId.localeCompare(b.variantId),
          );

          let subtotalPaise = 0;
          const snapshots: Array<{
            productId: string;
            variantId: string;
            productSlugSnapshot: string;
            productNameSnapshot: string;
            brandSnapshot: string;
            categorySnapshot: "TOP" | "BOTTOM" | "FOOTWEAR" | "ACCESSORY";
            audienceSnapshot: "MEN" | "WOMEN" | "KIDS" | "UNISEX";
            imageSnapshot: string;
            sizeSnapshot: string;
            unitPricePaiseSnapshot: number;
            quantity: number;
            lineTotalPaiseSnapshot: number;
          }> = [];

          for (const line of sortedItems) {
            const product = line.variant.product;
            const variant = line.variant;

            if (!product.isActive || !variant.isActive) {
              throw new AppError(
                "ITEM_UNAVAILABLE",
                `"${product.name}" (${variant.sizeLabel}) is no longer available. Please update your cart.`,
                409,
              );
            }

            // Conditional atomic stock decrement prevents overselling under concurrency!
            const decremented = await tx.productVariant.updateMany({
              where: {
                id: variant.id,
                isActive: true,
                stockQuantity: { gte: line.quantity },
              },
              data: {
                stockQuantity: { decrement: line.quantity },
              },
            });

            if (decremented.count !== 1) {
              throw new AppError(
                "INSUFFICIENT_STOCK",
                `"${product.name}" (${variant.sizeLabel}) does not have enough stock left. Please review your cart.`,
                409,
              );
            }

            const lineTotal = product.pricePaise * line.quantity;
            subtotalPaise += lineTotal;

            snapshots.push({
              productId: product.id,
              variantId: variant.id,
              productSlugSnapshot: product.slug,
              productNameSnapshot: product.name,
              brandSnapshot: product.brand,
              categorySnapshot: product.category,
              audienceSnapshot: product.audience,
              imageSnapshot: product.images[0] ?? "/products/placeholder.svg",
              sizeSnapshot: variant.sizeLabel,
              unitPricePaiseSnapshot: product.pricePaise,
              quantity: line.quantity,
              lineTotalPaiseSnapshot: lineTotal,
            });
          }

          const shippingPaise = FREE_SHIPPING_PAISE;
          const totalPaise = subtotalPaise + shippingPaise;

          // Authoritative price check against what the user saw
          if (totalPaise !== input.expectedTotalPaise) {
            throw new AppError(
              "PRICE_CHANGED_CONFLICT",
              "Prices or totals have updated since you opened checkout. Please review the new total before placing your order.",
              409,
              {
                details: {
                  serverTotalPaise: totalPaise,
                  expectedTotalPaise: input.expectedTotalPaise,
                  cartVersion: cart.version,
                },
              },
            );
          }

          // 4. Create immutable order and order-item snapshots
          const order = await tx.order.create({
            data: {
              orderNumber: generateOrderNumber(),
              userId,
              status: "CONFIRMED_MOCK",
              subtotalPaise,
              shippingPaise,
              totalPaise,
              currency: "INR",
              isMock: true,
              isSeedData: false,
              shippingName: input.shippingName,
              shippingCity: input.shippingCity,
              shippingNote: input.shippingNote || null,
              items: {
                create: snapshots,
              },
            },
          });

          // 5. Link idempotency record to created order
          await tx.checkoutAttempt.update({
            where: { id: attemptRow.id },
            data: { orderId: order.id },
          });

          // 6. Clear cart and increment version
          await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
          await tx.cart.update({
            where: { id: cart.id },
            data: { version: { increment: 1 } },
          });

          return order.id;
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          maxWait: 5000,
          timeout: 10000,
        },
      );

      const createdOrder = await getOrderById(userId, result);
      return { order: createdOrder, idempotentReplay: false };
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        // Another concurrent request with the same idempotencyKey won!
        const winner = await prisma.checkoutAttempt.findUnique({
          where: {
            userId_idempotencyKey: {
              userId,
              idempotencyKey: input.idempotencyKey,
            },
          },
        });
        if (winner) {
          if (winner.requestFingerprint !== fingerprint) {
            throw new AppError(
              "IDEMPOTENCY_KEY_CONFLICT",
              "This checkout key was already used for a different request.",
              409,
            );
          }
          if (winner.orderId) {
            const existingOrder = await getOrderById(userId, winner.orderId);
            return { order: existingOrder, idempotentReplay: true };
          }
        }
        throw new AppError(
          "CHECKOUT_IN_PROGRESS",
          "A checkout request with this key is currently processing. Please retry shortly.",
          409,
        );
      }

      if (isRetryableTransactionError(err) && attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 40 * attempt));
        continue;
      }

      throw err;
    }
  }

  throw new AppError(
    "CHECKOUT_CONFLICT",
    "Could not complete checkout due to concurrent updates. Please try again.",
    409,
  );
}
