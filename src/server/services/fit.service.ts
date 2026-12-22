import "server-only";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/api-response";
import { mapProductDetail } from "@/server/services/catalog.service";
import {
  recommendFit,
  type FitRecommendationResult,
} from "@/server/domain/fit-engine";
import type { FitRecommendRequest } from "@/schemas";

export async function getFitRecommendation(
  input: FitRecommendRequest,
): Promise<FitRecommendationResult> {
  const product = await prisma.product.findFirst({
    where: {
      OR: [{ id: input.productId }, { slug: input.productId }],
      isActive: true,
    },
    include: {
      variants: true,
      sizeChart: { include: { rows: true } },
    },
  });

  if (!product) {
    throw new AppError("PRODUCT_NOT_FOUND", "Product not found for fit recommendation.", 404);
  }

  const detail = mapProductDetail(product);
  return recommendFit(
    {
      id: detail.id,
      name: detail.name,
      brand: detail.brand,
      category: detail.category,
      audience: detail.audience,
      cut: detail.cut,
      stretchLevel: detail.stretchLevel,
      sizeChart: detail.sizeChart,
      variants: detail.variants,
    },
    {
      heightCm: input.heightCm,
      weightKg: input.weightKg,
      preferredFit: input.preferredFit,
      audience: input.audience ?? detail.audience,
      chestCm: input.chestCm,
      waistCm: input.waistCm,
      hipCm: input.hipCm,
      usualShoeSize: input.usualShoeSize,
    },
  );
}
