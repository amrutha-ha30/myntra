import { NextRequest } from "next/server";
import { AppError, handleRouteError, jsonOk } from "@/lib/api-response";
import { prisma } from "@/lib/prisma";
import { getProductFitLearning } from "@/server/services/fit-learning.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const product = await prisma.product.findFirst({
      where: { OR: [{ id }, { slug: id }], isActive: true },
      include: { variants: { orderBy: [{ sizeLabel: "asc" }] } },
    });

    if (!product) {
      throw new AppError("PRODUCT_NOT_FOUND", "Product not found.", 404);
    }

    const learning = await getProductFitLearning(
      product.id,
      product.variants.map((v) => v.sizeLabel),
      true,
    );
    return jsonOk(learning);
  } catch (err) {
    return handleRouteError(err);
  }
}
