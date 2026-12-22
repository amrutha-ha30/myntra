import { z } from "zod";
import {
  AudienceSchema,
  ColorFamilySchema,
  OccasionSchema,
  OutfitSlotSchema,
  PreferredFitSchema,
} from "@/schemas";

export const CreateSquadRoomSchema = z.object({
  name: z.string().trim().min(2, "Enter a room name (e.g. Riya's Sangeet)").max(80),
  occasion: OccasionSchema.default("ETHNIC"),
  palette: z
    .array(ColorFamilySchema)
    .min(1, "Select at least 1 colour for your room palette")
    .max(4, "Select up to 4 colours"),
  hostName: z.string().trim().min(1, "Enter your name").max(40),
  hostRole: z.string().trim().min(1).max(30).default("Host"),
  audience: AudienceSchema.default("WOMEN"),
  budgetPaise: z.number().int().min(50_000).max(5_000_000).default(500_000),
  preferredFit: PreferredFitSchema.default("REGULAR"),
  sizeLabel: z.string().trim().max(16).nullable().optional(),
  heightCm: z.coerce.number().min(95).max(230).nullable().optional(),
  weightKg: z.coerce.number().min(12).max(200).nullable().optional(),
  chestCm: z.coerce.number().min(50).max(160).nullable().optional(),
  waistCm: z.coerce.number().min(42).max(150).nullable().optional(),
  hipCm: z.coerce.number().min(50).max(165).nullable().optional(),
  usualShoeSize: z.coerce.number().min(1).max(14).nullable().optional(),
});

export const JoinSquadRoomSchema = z.object({
  displayName: z.string().trim().min(1, "Enter your name").max(40),
  roleLabel: z.string().trim().min(1, "Enter a role (e.g. Dad, Sister, Kid)").max(30),
  audience: AudienceSchema.default("MEN"),
  budgetPaise: z.number().int().min(50_000).max(5_000_000).default(500_000),
  preferredFit: PreferredFitSchema.default("REGULAR"),
  sizeLabel: z.string().trim().max(16).nullable().optional(),
  heightCm: z.coerce.number().min(95).max(230).nullable().optional(),
  weightKg: z.coerce.number().min(12).max(200).nullable().optional(),
  chestCm: z.coerce.number().min(50).max(160).nullable().optional(),
  waistCm: z.coerce.number().min(42).max(150).nullable().optional(),
  hipCm: z.coerce.number().min(50).max(165).nullable().optional(),
  usualShoeSize: z.coerce.number().min(1).max(14).nullable().optional(),
});

export const SwapSquadItemSchema = z.object({
  slot: OutfitSlotSchema,
  productId: z.string().trim().min(1),
  variantId: z.string().trim().min(1).nullable().optional(),
  isLocked: z.boolean().optional(),
});

export const WEDDING_PALETTE_PRESETS = [
  {
    id: "royal-sangeet",
    label: "Royal Maroon & Gold",
    colors: ["PINK_MAROON", "FESTIVE_GOLD", "WHITE_CREAM"] as const,
  },
  {
    id: "emerald-ivory",
    label: "Emerald, Gold & Ivory",
    colors: ["GREEN_OLIVE", "FESTIVE_GOLD", "WHITE_CREAM"] as const,
  },
  {
    id: "pastel-mehendi",
    label: "Pastel Blush & Ivory",
    colors: ["PASTEL", "WHITE_CREAM", "NEUTRAL"] as const,
  },
  {
    id: "navy-champagne",
    label: "Navy & Festive Gold",
    colors: ["BLUE_NAVY", "FESTIVE_GOLD", "WHITE_CREAM"] as const,
  },
] as const;
