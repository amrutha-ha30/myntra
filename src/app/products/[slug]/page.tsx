import { notFound } from "next/navigation";
import { getProductByIdOrSlug } from "@/server/services/catalog.service";
import { getProductFitLearning } from "@/server/services/fit-learning.service";
import { getActiveUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/api-response";
import { ProductDetailClient } from "@/components/catalog/product-detail-client";
import type { FitProfileDTO } from "@/types";

export const dynamic = "force-dynamic";

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  let product;
  try {
    product = await getProductByIdOrSlug(slug);
  } catch (err) {
    if (err instanceof AppError && err.status === 404) {
      notFound();
    }
    throw err;
  }

  const [user, fitLearning] = await Promise.all([
    getActiveUser(),
    getProductFitLearning(
      product.id,
      product.variants.map((v) => v.sizeLabel),
      true,
    ),
  ]);

  let initialFitProfile: FitProfileDTO | null = null;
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
  }

  return (
    <ProductDetailClient
      product={product}
      initialFitProfile={initialFitProfile}
      isAuthenticated={Boolean(user)}
      fitLearning={fitLearning}
    />
  );
}
