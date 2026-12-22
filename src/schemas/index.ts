import { z } from "zod";
import {
  MAX_CART_LINE_QUANTITY,
  MAX_CATALOG_PAGE_SIZE,
  MAX_OUTFIT_BUDGET_PAISE,
  MIN_OUTFIT_BUDGET_PAISE,
} from "@/lib/constants";

export const RoleSchema = z.enum(["CUSTOMER", "ADMIN"]);
export const PreferredFitSchema = z.enum(["SLIM", "REGULAR", "RELAXED"]);
export const AudienceSchema = z.enum(["MEN", "WOMEN", "KIDS", "UNISEX"]);
export const ProductCategorySchema = z.enum(["TOP", "BOTTOM", "FOOTWEAR", "ACCESSORY"]);
export const OccasionSchema = z.enum(["CASUAL", "ETHNIC", "PARTY", "OFFICE"]);
export const ColorFamilySchema = z.enum([
  "NEUTRAL",
  "WHITE_CREAM",
  "BLACK_CHARCOAL",
  "BLUE_NAVY",
  "EARTH_BROWN",
  "GREEN_OLIVE",
  "PINK_MAROON",
  "FESTIVE_GOLD",
  "PASTEL",
]);
export const PatternSchema = z.enum([
  "SOLID",
  "STRIPE",
  "CHECK",
  "PRINT",
  "TEXTURED",
  "EMBROIDERED",
]);
export const FormalitySchema = z.enum(["CASUAL", "SMART_CASUAL", "FORMAL", "FESTIVE"]);
export const GarmentCutSchema = z.enum(["SLIM", "REGULAR", "RELAXED", "TAILORED", "STANDARD"]);
export const StretchLevelSchema = z.enum(["NONE", "LOW", "MEDIUM", "HIGH"]);
export const SizeSystemSchema = z.enum(["APPAREL_ALPHA", "FOOTWEAR_UK", "ONE_SIZE"]);
export const ThirdSlotTypeSchema = z.enum(["FOOTWEAR", "ACCESSORY"]);
export const OutfitSlotSchema = z.enum(["TOP", "BOTTOM", "THIRD"]);
export const FitOutcomeSchema = z.enum([
  "JUST_RIGHT",
  "TOO_TIGHT",
  "TOO_LOOSE",
  "TOO_SHORT",
  "TOO_LONG",
  "NOT_TRIED",
]);
export const ReturnReasonSchema = z.enum(["SIZE", "STYLE", "QUALITY", "OTHER"]);
export const CatalogSortSchema = z.enum([
  "recommended",
  "price_asc",
  "price_desc",
  "newest",
]);

// Helper for multi-value query params (comma-separated or repeated)
const csvParam = <T extends z.ZodTypeAny>(itemSchema: T) =>
  z.preprocess((val) => {
    if (val === undefined || val === null || val === "") return undefined;
    if (Array.isArray(val)) {
      return val
        .flatMap((v) => String(v).split(","))
        .map((s) => s.trim())
        .filter(Boolean);
    }
    return String(val)
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }, z.array(itemSchema).max(20).optional());

export const CatalogQuerySchema = z
  .object({
    q: z
      .string()
      .trim()
      .max(120, "Search query must be 120 characters or fewer")
      .optional(),
    audience: csvParam(AudienceSchema),
    category: csvParam(ProductCategorySchema),
    occasion: csvParam(OccasionSchema),
    size: csvParam(z.string().trim().min(1).max(16)),
    minPrice: z.coerce
      .number()
      .int("Minimum price must be a whole number (paise)")
      .min(0)
      .max(10_000_000)
      .optional(),
    maxPrice: z.coerce
      .number()
      .int("Maximum price must be a whole number (paise)")
      .min(0)
      .max(10_000_000)
      .optional(),
    sort: CatalogSortSchema.default("recommended"),
    page: z.coerce.number().int().min(1).max(1000).default(1),
    pageSize: z.coerce.number().int().min(1).max(MAX_CATALOG_PAGE_SIZE).default(12),
  })
  .refine(
    (data) =>
      data.minPrice === undefined ||
      data.maxPrice === undefined ||
      data.minPrice <= data.maxPrice,
    {
      message: "Minimum price cannot exceed maximum price.",
      path: ["minPrice"],
    },
  );

export type CatalogQueryInput = z.infer<typeof CatalogQuerySchema>;

const optionalMeasurement = (min: number, max: number, label: string) =>
  z.preprocess(
    (val) => {
      if (val === "" || val === null || val === undefined) return null;
      return val;
    },
    z
      .coerce
      .number()
      .finite()
      .min(min, `${label} must be at least ${min}`)
      .max(max, `${label} must be at most ${max}`)
      .nullable()
      .optional(),
  );

export const UpdateProfileSchema = z.object({
  name: z.string().trim().min(2, "Display name must be at least 2 characters").max(80).optional(),
  fitProfile: z
    .object({
      heightCm: optionalMeasurement(95, 230, "Height (cm)"),
      weightKg: optionalMeasurement(12, 200, "Weight (kg)"),
      preferredFit: PreferredFitSchema.default("REGULAR"),
      audience: AudienceSchema.default("MEN"),
      chestCm: optionalMeasurement(50, 160, "Chest (cm)"),
      waistCm: optionalMeasurement(42, 150, "Waist (cm)"),
      hipCm: optionalMeasurement(50, 165, "Hip (cm)"),
      usualShoeSize: optionalMeasurement(1, 14, "Shoe size (UK)"),
    })
    .optional(),
});

export type UpdateProfileInput = z.infer<typeof UpdateProfileSchema>;

export const FitRecommendRequestSchema = z.object({
  productId: z.string().trim().min(1, "Product ID is required").max(100),
  heightCm: optionalMeasurement(95, 230, "Height (cm)"),
  weightKg: optionalMeasurement(12, 200, "Weight (kg)"),
  preferredFit: PreferredFitSchema.default("REGULAR"),
  audience: AudienceSchema.optional(),
  chestCm: optionalMeasurement(50, 160, "Chest (cm)"),
  waistCm: optionalMeasurement(42, 150, "Waist (cm)"),
  hipCm: optionalMeasurement(50, 165, "Hip (cm)"),
  usualShoeSize: optionalMeasurement(1, 14, "Shoe size (UK)"),
});

export type FitRecommendRequest = z.infer<typeof FitRecommendRequestSchema>;

export const OutfitSlotInputSchema = z.object({
  slot: OutfitSlotSchema,
  productId: z.string().trim().min(1).max(100),
  selectedVariantId: z.string().trim().min(1).max(100).nullable().optional(),
  isLocked: z.boolean().default(false),
});

export const OutfitSuggestRequestSchema = z.object({
  audience: AudienceSchema.optional(),
  occasion: OccasionSchema,
  budgetPaise: z.number().int().min(MIN_OUTFIT_BUDGET_PAISE).max(MAX_OUTFIT_BUDGET_PAISE),
  thirdSlotType: ThirdSlotTypeSchema.default("FOOTWEAR"),
  currentItems: z.array(OutfitSlotInputSchema).max(3).default([]),
  excludedCombinationKeys: z.array(z.string().max(320)).max(100).default([]),
  mode: z.enum(["INITIAL", "REMIX"]).default("REMIX"),
  preferredSizeBySlot: z
    .object({
      TOP: z.string().max(16).optional(),
      BOTTOM: z.string().max(16).optional(),
      THIRD: z.string().max(16).optional(),
    })
    .optional(),
});

export type OutfitSuggestRequest = z.infer<typeof OutfitSuggestRequestSchema>;

export const CreateOutfitSchema = z.object({
  title: z.string().trim().min(2, "Give your look a name (at least 2 characters)").max(80),
  audience: AudienceSchema.default("MEN"),
  occasion: OccasionSchema,
  budgetPaise: z.number().int().min(MIN_OUTFIT_BUDGET_PAISE).max(MAX_OUTFIT_BUDGET_PAISE),
  thirdSlotType: ThirdSlotTypeSchema.default("FOOTWEAR"),
  styleNotes: z.array(z.string().trim().max(200)).max(6).default([]),
  items: z
    .array(OutfitSlotInputSchema)
    .length(3, "An outfit must include all three slots (Top, Bottom, and Third item)")
    .refine(
      (items) => new Set(items.map((i) => i.slot)).size === 3,
      "Each slot (TOP, BOTTOM, THIRD) must be unique",
    ),
});

export const UpdateOutfitSchema = z.object({
  title: z.string().trim().min(2).max(80).optional(),
  audience: AudienceSchema.optional(),
  occasion: OccasionSchema.optional(),
  budgetPaise: z.number().int().min(MIN_OUTFIT_BUDGET_PAISE).max(MAX_OUTFIT_BUDGET_PAISE).optional(),
  thirdSlotType: ThirdSlotTypeSchema.optional(),
  styleNotes: z.array(z.string().trim().max(200)).max(6).optional(),
  items: z
    .array(OutfitSlotInputSchema)
    .length(3)
    .refine(
      (items) => new Set(items.map((i) => i.slot)).size === 3,
      "Each slot (TOP, BOTTOM, THIRD) must be unique",
    )
    .optional(),
});

export const AddCartItemSchema = z.object({
  variantId: z.string().trim().min(1, "Please select a size").max(100),
  quantity: z.number().int().min(1).max(MAX_CART_LINE_QUANTITY).default(1),
});

export const AddCartOutfitSchema = z.object({
  items: z
    .array(
      z.object({
        slot: OutfitSlotSchema,
        variantId: z.string().trim().min(1, "Please select a size for every item").max(100),
        quantity: z.number().int().min(1).max(MAX_CART_LINE_QUANTITY).default(1),
      }),
    )
    .length(3, "All three outfit items are required to add the complete look")
    .refine(
      (items) => new Set(items.map((i) => i.slot)).size === 3,
      "Each outfit slot must appear once",
    ),
});

export const UpdateCartItemSchema = z.object({
  quantity: z.number().int().min(1).max(MAX_CART_LINE_QUANTITY),
});

export const CheckoutRequestSchema = z.object({
  expectedCartVersion: z.number().int().min(1),
  expectedTotalPaise: z.number().int().min(0),
  idempotencyKey: z
    .string()
    .trim()
    .min(8, "Invalid idempotency key")
    .max(128, "Idempotency key is too long"),
  shippingName: z.string().trim().min(2, "Enter recipient name").max(80),
  shippingCity: z.string().trim().min(2, "Enter city").max(80),
  shippingNote: z.string().trim().max(240).optional(),
});

export type CheckoutRequest = z.infer<typeof CheckoutRequestSchema>;

export const FitFeedbackSchema = z
  .object({
    fitOutcome: FitOutcomeSchema,
    wouldReturn: z.boolean().default(false),
    returnReason: ReturnReasonSchema.nullable().optional(),
    comment: z.string().trim().max(500, "Comment must be 500 characters or fewer").optional(),
  })
  .refine(
    (data) => !data.wouldReturn || data.returnReason != null,
    {
      message: "Please choose a reason if you would return this item.",
      path: ["returnReason"],
    },
  );

export type FitFeedbackInput = z.infer<typeof FitFeedbackSchema>;

export const OutfitDraftSchema = z.object({
  version: z.literal(1),
  audience: AudienceSchema.optional().default("MEN"),
  occasion: OccasionSchema,
  budgetPaise: z.number().int().min(MIN_OUTFIT_BUDGET_PAISE).max(MAX_OUTFIT_BUDGET_PAISE),
  thirdSlotType: ThirdSlotTypeSchema,
  title: z.string().max(80).default(""),
  items: z.object({
    TOP: z
      .object({
        productId: z.string(),
        selectedVariantId: z.string().nullable(),
        isLocked: z.boolean(),
      })
      .nullable(),
    BOTTOM: z
      .object({
        productId: z.string(),
        selectedVariantId: z.string().nullable(),
        isLocked: z.boolean(),
      })
      .nullable(),
    THIRD: z
      .object({
        productId: z.string(),
        selectedVariantId: z.string().nullable(),
        isLocked: z.boolean(),
      })
      .nullable(),
  }),
  sourceOutfitId: z.string().nullable().optional(),
  updatedAt: z.string(),
});

export type OutfitDraft = z.infer<typeof OutfitDraftSchema>;
