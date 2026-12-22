import "server-only";
import { prisma } from "@/lib/prisma";
import {
  aggregateProductFitLearning,
  buildSizeChartReviewAlerts,
  type ProductFitLearningDTO,
  type RawFitFeedbackEntry,
  type SizeChartReviewAlertDTO,
} from "@/server/domain/fit-learning";

async function loadRawFitFeedbackEntries(
  where: { includeDemoData?: boolean; productId?: string } = {},
): Promise<RawFitFeedbackEntry[]> {
  const rows = await prisma.fitFeedback.findMany({
    where: {
      ...(where.includeDemoData === false ? { isSeedData: false } : {}),
      ...(where.productId ? { orderItem: { productId: where.productId } } : {}),
    },
    include: {
      orderItem: {
        select: {
          id: true,
          productId: true,
          productNameSnapshot: true,
          productSlugSnapshot: true,
          brandSnapshot: true,
          categorySnapshot: true,
          audienceSnapshot: true,
          sizeSnapshot: true,
        },
      },
    },
  });

  return rows.map((f) => ({
    orderItemId: f.orderItemId,
    productId: f.orderItem.productId,
    productName: f.orderItem.productNameSnapshot,
    productSlug: f.orderItem.productSlugSnapshot,
    brand: f.orderItem.brandSnapshot,
    category: f.orderItem.categorySnapshot,
    audience: f.orderItem.audienceSnapshot,
    sizeLabel: f.orderItem.sizeSnapshot,
    fitOutcome: f.fitOutcome,
    wouldReturn: f.wouldReturn,
  }));
}

export async function getProductFitLearning(
  productId: string,
  orderedSizes: readonly string[] = [],
  includeDemoData = true,
): Promise<ProductFitLearningDTO> {
  const entries = await loadRawFitFeedbackEntries({ productId, includeDemoData });
  return aggregateProductFitLearning(productId, entries, orderedSizes);
}

export async function getAdminSizeChartAlerts(
  includeDemoData = true,
): Promise<SizeChartReviewAlertDTO[]> {
  const entries = await loadRawFitFeedbackEntries({ includeDemoData });
  return buildSizeChartReviewAlerts(entries);
}
