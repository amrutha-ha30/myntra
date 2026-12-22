import { NextRequest } from "next/server";
import { AppError, handleRouteError, jsonOk } from "@/lib/api-response";
import { FitVisionTryOnSchema } from "@/schemas/fitvision";
import { prisma } from "@/lib/prisma";
import {
  generateVirtualTryOn,
  getTryOnConfigStatus,
} from "@/server/services/fitvision-tryon.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET() {
  return jsonOk(getTryOnConfigStatus());
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = FitVisionTryOnSchema.parse(body);

    const product = await prisma.product.findUnique({
      where: { id: parsed.productId },
      select: {
        id: true,
        name: true,
        brand: true,
        category: true,
        audience: true,
        primaryColor: true,
        fabric: true,
        pattern: true,
        isActive: true,
      },
    });

    if (!product || !product.isActive) {
      throw new AppError("PRODUCT_NOT_FOUND", "Selected product was not found.", 404);
    }

    if (
      product.audience === "KIDS" &&
      parsed.useDemoModel === false &&
      parsed.guardianConsent !== true
    ) {
      throw new AppError(
        "GUARDIAN_CONSENT_REQUIRED",
        "Guardian confirmation is required before uploading a child's photo for third-party Virtual Try-On processing.",
        400,
      );
    }

    if (!parsed.garmentImageDataUrl) {
      throw new AppError(
        "INVALID_GARMENT_IMAGE",
        "Garment reference image is required for virtual try-on.",
        400,
      );
    }

    const garmentDescription =
      parsed.garmentDescription?.trim() ||
      `${product.primaryColor} ${product.pattern.toLowerCase()} ${product.fabric.toLowerCase()} ${product.name} by ${product.brand}`;

    const result = await generateVirtualTryOn({
      useDemoModel: parsed.useDemoModel,
      personImageDataUrl: parsed.personImageDataUrl,
      garmentImageDataUrl: parsed.garmentImageDataUrl,
      garmentDescription,
      productCategory: product.category,
    });

    return jsonOk({
      ...result,
      productId: product.id,
      productName: product.name,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
