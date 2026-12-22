export const MAX_CART_LINE_QUANTITY = 10;
export const DEFAULT_CATALOG_PAGE_SIZE = 12;
export const MAX_CATALOG_PAGE_SIZE = 48;
export const DEFAULT_OUTFIT_BUDGET_PAISE = 250_000; // ₹2,500
export const MIN_OUTFIT_BUDGET_PAISE = 10_000; // ₹100
export const MAX_OUTFIT_BUDGET_PAISE = 5_000_000; // ₹50,000
export const FREE_SHIPPING_PAISE = 0;

export const DRAFT_STORAGE_KEY = "fittogether:outfit-draft:v1";
export const DRAFT_SCHEMA_VERSION = 1;

export const AUDIENCE_LABELS = {
  MEN: "Men",
  WOMEN: "Women",
  KIDS: "Kids",
  UNISEX: "Unisex",
} as const;

export const AUDIENCES = ["MEN", "WOMEN", "KIDS", "UNISEX"] as const;
export const SHOPPABLE_AUDIENCES = ["MEN", "WOMEN", "KIDS"] as const;

export const CATEGORY_LABELS = {
  TOP: "Tops",
  BOTTOM: "Bottoms",
  FOOTWEAR: "Footwear",
  ACCESSORY: "Accessories",
} as const;

export const OCCASION_LABELS = {
  OFFICE: "Office",
  CASUAL: "Casual",
  ETHNIC: "Ethnic",
  PARTY: "Party",
} as const;

export const PREFERRED_FIT_LABELS = {
  SLIM: "Slim",
  REGULAR: "Regular",
  RELAXED: "Relaxed",
} as const;

export const FIT_OUTCOME_LABELS = {
  JUST_RIGHT: "Just right",
  TOO_TIGHT: "Too tight",
  TOO_LOOSE: "Too loose",
  TOO_SHORT: "Too short",
  TOO_LONG: "Too long",
  NOT_TRIED: "Not tried yet",
} as const;

export const RETURN_REASON_LABELS = {
  SIZE: "Size issue",
  STYLE: "Style mismatch",
  QUALITY: "Quality concern",
  OTHER: "Other",
} as const;

export const COLOR_FAMILY_LABELS = {
  NEUTRAL: "Neutral",
  WHITE_CREAM: "White / Cream",
  BLACK_CHARCOAL: "Black / Charcoal",
  BLUE_NAVY: "Blue / Navy",
  EARTH_BROWN: "Earth / Brown",
  GREEN_OLIVE: "Green / Olive",
  PINK_MAROON: "Pink / Maroon",
  FESTIVE_GOLD: "Festive Gold",
  PASTEL: "Pastel",
} as const;

export const FORMALITY_LABELS = {
  CASUAL: "Casual",
  SMART_CASUAL: "Smart Casual",
  FORMAL: "Formal",
  FESTIVE: "Festive",
} as const;

export const PATTERN_LABELS = {
  SOLID: "Solid",
  STRIPE: "Striped",
  CHECK: "Checked",
  PRINT: "Printed",
  TEXTURED: "Textured",
  EMBROIDERED: "Embroidered",
} as const;

export const STRETCH_LABELS = {
  NONE: "No stretch",
  LOW: "Slight stretch",
  MEDIUM: "Medium stretch",
  HIGH: "High stretch",
} as const;

export const SIZING_ISSUE_OUTCOMES = [
  "TOO_TIGHT",
  "TOO_LOOSE",
  "TOO_SHORT",
  "TOO_LONG",
] as const;

export const APPAREL_SIZES = ["XS", "S", "M", "L", "XL"] as const;
export const KIDS_APPAREL_SIZES = ["4Y", "6Y", "8Y", "10Y", "12Y"] as const;
export const FOOTWEAR_UK_SIZES = ["3", "4", "5", "6", "7", "8", "9", "10"] as const;
export const KIDS_FOOTWEAR_UK_SIZES = ["K1", "K2", "K3", "K4", "K5"] as const;
export const ALL_FILTER_SIZES = [
  "XS",
  "S",
  "M",
  "L",
  "XL",
  "4Y",
  "6Y",
  "8Y",
  "10Y",
  "12Y",
  "K1",
  "K2",
  "K3",
  "K4",
  "K5",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "ONE_SIZE",
] as const;

export function expandAudienceFilter(
  audiences: readonly ("MEN" | "WOMEN" | "KIDS" | "UNISEX")[],
): ("MEN" | "WOMEN" | "KIDS" | "UNISEX")[] {
  const expanded = new Set<"MEN" | "WOMEN" | "KIDS" | "UNISEX">(audiences);
  if (expanded.has("MEN") || expanded.has("WOMEN") || expanded.has("KIDS")) {
    expanded.add("UNISEX");
  }
  return Array.from(expanded);
}

export function isAudienceCompatible(
  productAudience: "MEN" | "WOMEN" | "KIDS" | "UNISEX",
  targetAudience?: "MEN" | "WOMEN" | "KIDS" | "UNISEX" | null,
): boolean {
  if (!targetAudience) return true;
  if (targetAudience === "UNISEX") return productAudience === "UNISEX";
  return productAudience === targetAudience || productAudience === "UNISEX";
}

export const FIT_CONFIDENCE_CAPS = {
  HEIGHT_WEIGHT_ONLY: 55,
  MEASUREMENT_BASED: 85,
  FOOTWEAR_SUPPLIED: 85,
} as const;
