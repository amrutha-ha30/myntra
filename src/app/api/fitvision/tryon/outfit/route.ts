import { NextRequest } from "next/server";
import { AppError, handleRouteError, jsonOk } from "@/lib/api-response";
import { prisma } from "@/lib/prisma";
import { FitVisionOutfitTryOnSchema } from "@/schemas/fitvision";
import {
  generateOutfitVirtualTryOn,
  type OutfitTryOnSlot,
} from "@/server/services/fitvision-tryon.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 180;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = FitVisionOutfitTryOnSchema.parse(body);

    const requestedSlots: Array<{
      slot: OutfitTryOnSlot;
      productId: string;
      garmentImageDataUrl: string;
    }> = [];

    if (parsed.top) {
      requestedSlots.push({
        slot: "TOP",
        productId: parsed.top.productId,
        garmentImageDataUrl: parsed.top.garmentImageDataUrl,
      });
    }
    if (parsed.bottom) {
      requestedSlots.push({
        slot: "BOTTOM",
        productId: parsed.bottom.productId,
        garmentImageDataUrl: parsed.bottom.garmentImageDataUrl,
      });
    }
    if (parsed.footwear) {
      requestedSlots.push({
        slot: "FOOTWEAR",
        productId: parsed.footwear.productId,
        garmentImageDataUrl: parsed.footwear.garmentImageDataUrl,
      });
    }

    const products = await prisma.product.findMany({
      where: {
        id: { in: requestedSlots.map((s) => s.productId) },
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        brand: true,
        category: true,
        audience: true,
      },
    });

    const productById = new Map(products.map((p) => [p.id, p]));
    const validatedItems: Array<{
      slot: OutfitTryOnSlot;
      productId: string;
      productName: string;
      brand: string;
    }> = [];

    for (const req of requestedSlots) {
      const product = productById.get(req.productId);
      if (!product) {
        throw new AppError(
          "PRODUCT_NOT_FOUND",
          `Selected ${req.slot} product was not found or is inactive.`,
          404,
        );
      }
      if (product.category !== req.slot) {
        throw new AppError(
          "CATEGORY_MISMATCH",
          `Selected product "${product.name}" is a ${product.category}, not a ${req.slot}.`,
          400,
        );
      }
      validatedItems.push({
        slot: req.slot,
        productId: product.id,
        productName: product.name,
        brand: product.brand,
      });
    }

    const includesKidsProduct = validatedItems.some(
      (item) => productById.get(item.productId)?.audience === "KIDS",
    );
    if (
      includesKidsProduct &&
      parsed.useDemoModel === false &&
      parsed.guardianConsent !== true
    ) {
      throw new AppError(
        "GUARDIAN_CONSENT_REQUIRED",
        "Guardian confirmation is required before uploading a child's photo for third-party Virtual Try-On processing.",
        400,
      );
    }

    const result = await generateOutfitVirtualTryOn({
      useDemoModel: parsed.useDemoModel,
      personImageDataUrl: parsed.personImageDataUrl,
      topImageDataUrl: parsed.top?.garmentImageDataUrl,
      bottomImageDataUrl: parsed.bottom?.garmentImageDataUrl,
      footwearImageDataUrl: parsed.footwear?.garmentImageDataUrl,
    });

    return jsonOk({
      ...result,
      items: validatedItems,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
