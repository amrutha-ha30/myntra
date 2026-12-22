import "server-only";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/api-response";
import type { FitFeedbackInput } from "@/schemas";
import type { FitFeedbackDTO, OrderDTO } from "@/types";

const orderInclude = {
  items: {
    include: {
      feedback: true,
    },
    orderBy: [{ id: "asc" as const }],
  },
};

function mapOrder(
  order: Awaited<ReturnType<typeof prisma.order.findFirst<{ include: typeof orderInclude }>>>,
): OrderDTO {
  if (!order) {
    throw new AppError("ORDER_NOT_FOUND", "Order not found.", 404);
  }
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    subtotalPaise: order.subtotalPaise,
    shippingPaise: order.shippingPaise,
    totalPaise: order.totalPaise,
    currency: order.currency,
    isMock: order.isMock,
    isSeedData: order.isSeedData,
    shippingName: order.shippingName,
    shippingCity: order.shippingCity,
    shippingNote: order.shippingNote,
    items: order.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      variantId: item.variantId,
      productSlugSnapshot: item.productSlugSnapshot,
      productNameSnapshot: item.productNameSnapshot,
      brandSnapshot: item.brandSnapshot,
      categorySnapshot: item.categorySnapshot,
      audienceSnapshot: item.audienceSnapshot,
      imageSnapshot: item.imageSnapshot,
      sizeSnapshot: item.sizeSnapshot,
      unitPricePaiseSnapshot: item.unitPricePaiseSnapshot,
      quantity: item.quantity,
      lineTotalPaiseSnapshot: item.lineTotalPaiseSnapshot,
      feedback: item.feedback
        ? {
            id: item.feedback.id,
            orderItemId: item.feedback.orderItemId,
            fitOutcome: item.feedback.fitOutcome,
            wouldReturn: item.feedback.wouldReturn,
            returnReason: item.feedback.returnReason,
            comment: item.feedback.comment,
            isSeedData: item.feedback.isSeedData,
            createdAt: item.feedback.createdAt.toISOString(),
            updatedAt: item.feedback.updatedAt.toISOString(),
          }
        : null,
    })),
    createdAt: order.createdAt.toISOString(),
  };
}

export async function listUserOrders(userId: string): Promise<OrderDTO[]> {
  const orders = await prisma.order.findMany({
    where: { userId },
    include: orderInclude,
    orderBy: [{ createdAt: "desc" }],
  });
  return orders.map(mapOrder);
}

export async function getOrderById(userId: string, orderId: string): Promise<OrderDTO> {
  const order = await prisma.order.findFirst({
    where: { id: orderId, userId },
    include: orderInclude,
  });
  if (!order) {
    throw new AppError("ORDER_NOT_FOUND", "This order could not be found.", 404);
  }
  return mapOrder(order);
}

export async function upsertOrderItemFeedback(
  userId: string,
  orderItemId: string,
  input: FitFeedbackInput,
): Promise<FitFeedbackDTO> {
  const orderItem = await prisma.orderItem.findFirst({
    where: { id: orderItemId },
    include: { order: { select: { userId: true } } },
  });

  if (!orderItem) {
    throw new AppError("ORDER_ITEM_NOT_FOUND", "Order item not found.", 404);
  }

  if (orderItem.order.userId !== userId) {
    throw new AppError("FORBIDDEN", "You can only submit feedback for your own orders.", 403);
  }

  const returnReason = input.wouldReturn ? (input.returnReason ?? null) : null;

  const feedback = await prisma.fitFeedback.upsert({
    where: { orderItemId },
    create: {
      orderItemId,
      userId,
      fitOutcome: input.fitOutcome,
      wouldReturn: input.wouldReturn,
      returnReason,
      comment: input.comment?.trim() || null,
      isSeedData: false,
    },
    update: {
      fitOutcome: input.fitOutcome,
      wouldReturn: input.wouldReturn,
      returnReason,
      comment: input.comment?.trim() || null,
      isSeedData: false,
    },
  });

  return {
    id: feedback.id,
    orderItemId: feedback.orderItemId,
    fitOutcome: feedback.fitOutcome,
    wouldReturn: feedback.wouldReturn,
    returnReason: feedback.returnReason,
    comment: feedback.comment,
    isSeedData: feedback.isSeedData,
    createdAt: feedback.createdAt.toISOString(),
    updatedAt: feedback.updatedAt.toISOString(),
  };
}
