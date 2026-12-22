import { z } from "zod";
import { AudienceSchema, ColorFamilySchema, OccasionSchema } from "@/schemas";
import { MIN_OUTFIT_BUDGET_PAISE, MAX_OUTFIT_BUDGET_PAISE } from "@/lib/constants";

export const FitVisionFitPreferenceSchema = z.enum([
  "SLIM",
  "REGULAR",
  "RELAXED",
  "OVERSIZED",
]);

export const BodyProfileEstimateSchema = z.object({
  shoulderToHipRatio: z.number().min(0.4).max(2.5),
  torsoToLegRatio: z.number().min(0.3).max(2.0),
  frameType: z.enum(["BROAD_SHOULDERS", "BALANCED", "LOWER_EMPHASIS"]),
  torsoType: z.enum(["LONG_TORSO", "BALANCED_PROPORTIONS", "LONG_LEGS"]),
  fullBodyScore: z.number().min(0).max(1),
  landmarksDetected: z.number().int().min(0).max(33),
  disclaimer: z.string().max(400),
});

export const FitVisionRecommendSchema = z.object({
  bodyProfile: BodyProfileEstimateSchema.nullable().optional(),
  audience: AudienceSchema.optional(),
  preferredFit: FitVisionFitPreferenceSchema.default("REGULAR"),
  occasion: OccasionSchema.default("CASUAL"),
  budgetPaise: z.number().int().min(MIN_OUTFIT_BUDGET_PAISE).max(MAX_OUTFIT_BUDGET_PAISE),
  preferredColors: z.array(ColorFamilySchema).max(9).default([]),
  thirdSlotType: z.enum(["FOOTWEAR", "ACCESSORY", "ANY"]).default("ANY"),
});

export const FitVisionTryOnSchema = z.object({
  productId: z.string().min(1, "Select a product to try on."),
  /** When true (default), the server uses the built-in /demo/virtual-tryon-model.png asset */
  useDemoModel: z.boolean().default(true),
  /** Optional base64 data URI (JPEG/PNG/WebP) of a user-uploaded person photo */
  personImageDataUrl: z
    .string()
    .min(32, "Uploaded person image is invalid.")
    .max(12_000_000, "Uploaded image exceeds the maximum allowed size.")
    .optional(),
  /** Rasterized PNG/JPEG data URI for SVG catalog assets */
  garmentImageDataUrl: z
    .string()
    .max(6_000_000, "Garment reference image exceeds the maximum allowed size.")
    .optional(),
  garmentDescription: z.string().max(240).optional(),
  /** Required when uploading a photo for KIDS products */
  guardianConsent: z.boolean().optional(),
});

const OutfitSlotPayloadSchema = z.object({
  productId: z.string().min(1, "Select a valid product."),
  garmentImageDataUrl: z
    .string()
    .min(32, "Garment reference image is invalid.")
    .max(6_000_000, "Garment reference image exceeds the maximum allowed size."),
});

export const FitVisionOutfitTryOnSchema = z
  .object({
    /** When true (default), the server uses the built-in /demo/virtual-tryon-model.png asset */
    useDemoModel: z.boolean().default(true),
    /** Optional base64 data URI (JPEG/PNG/WebP) of a user-uploaded person photo */
    personImageDataUrl: z
      .string()
      .min(32, "Uploaded person image is invalid.")
      .max(12_000_000, "Uploaded image exceeds the maximum allowed size.")
      .optional(),
    top: OutfitSlotPayloadSchema.optional(),
    bottom: OutfitSlotPayloadSchema.optional(),
    footwear: OutfitSlotPayloadSchema.optional(),
    /** Required when uploading a photo for KIDS products */
    guardianConsent: z.boolean().optional(),
  })
  .refine(
    (data) => Boolean(data.top || data.bottom || data.footwear),
    {
      message: "Select at least one item (TOP, BOTTOM, or FOOTWEAR) to generate a try-on.",
      path: ["top"],
    },
  );

export type FitVisionRecommendInputDTO = z.infer<typeof FitVisionRecommendSchema>;
export type FitVisionTryOnInputDTO = z.infer<typeof FitVisionTryOnSchema>;
export type FitVisionOutfitTryOnInputDTO = z.infer<typeof FitVisionOutfitTryOnSchema>;
