import { z } from "zod";
import { NextRequest } from "next/server";
import { handleRouteError, jsonOk } from "@/lib/api-response";
import { getActiveUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { mapProductDetail } from "@/server/services/catalog.service";
import { evaluateWholeOutfitConfidence } from "@/server/domain/outfit-confidence";
import type { OutfitSlot } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const OutfitConfidenceRequestSchema = z.object({
  items: z
    .array(
      z.object({
        slot: z.enum(["TOP", "BOTTOM", "THIRD"]),
        productId: z.string().min(1),
        selectedVariantId: z.string().nullable().optional(),
      }),
    )
    .min(1)
    .max(3),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = OutfitConfidenceRequestSchema.parse(body);

    const user = await getActiveUser(request.headers);
    const fitProfile = user
      ? await prisma.fitProfile.findUnique({ where: { userId: user.id } })
      : null;

    const productIds = parsed.items.map((i) => i.productId);
    const allProducts = await prisma.product.findMany({
      where: { isActive: true },
      include: {
        variants: true,
        sizeChart: { include: { rows: true } },
      },
    });

    const details = allProducts.map(mapProductDetail);
    const byId = new Map(details.map((p) => [p.id, p]));

    const evaluatedInput = parsed.items
      .map((item) => {
        const prod = byId.get(item.productId);
        if (!prod) return null;
        return {
          slot: item.slot as OutfitSlot,
          product: {
            id: prod.id,
            name: prod.name,
            brand: prod.brand,
            category: prod.category,
            audience: prod.audience,
            cut: prod.cut,
            stretchLevel: prod.stretchLevel,
            sizeChart: prod.sizeChart,
            variants: prod.variants,
          },
          selectedVariantId: item.selectedVariantId ?? null,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    // Filter out already-selected products when computing alternatives
    const selectedSet = new Set(productIds);
    const alternativeCatalog = details
      .filter((d) => !selectedSet.has(d.id))
      .map((d) => ({
        id: d.id,
        name: d.name,
        brand: d.brand,
        category: d.category,
        audience: d.audience,
        cut: d.cut,
        stretchLevel: d.stretchLevel,
        sizeChart: d.sizeChart,
        variants: d.variants,
      }));

    const result = evaluateWholeOutfitConfidence(
      evaluatedInput,
      fitProfile
        ? {
            heightCm: fitProfile.heightCm,
            weightKg: fitProfile.weightKg,
            preferredFit: fitProfile.preferredFit,
            chestCm: fitProfile.chestCm,
            waistCm: fitProfile.waistCm,
            hipCm: fitProfile.hipCm,
            usualShoeSize: fitProfile.usualShoeSize,
          }
        : null,
      alternativeCatalog,
    );

    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
