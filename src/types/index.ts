export type Role = "CUSTOMER" | "ADMIN";
export type PreferredFit = "SLIM" | "REGULAR" | "RELAXED";
export type Audience = "MEN" | "WOMEN" | "KIDS" | "UNISEX";
export type ProductCategory = "TOP" | "BOTTOM" | "FOOTWEAR" | "ACCESSORY";
export type Occasion = "CASUAL" | "ETHNIC" | "PARTY" | "OFFICE";
export type ColorFamily =
  | "NEUTRAL"
  | "WHITE_CREAM"
  | "BLACK_CHARCOAL"
  | "BLUE_NAVY"
  | "EARTH_BROWN"
  | "GREEN_OLIVE"
  | "PINK_MAROON"
  | "FESTIVE_GOLD"
  | "PASTEL";
export type Pattern = "SOLID" | "STRIPE" | "CHECK" | "PRINT" | "TEXTURED" | "EMBROIDERED";
export type Formality = "CASUAL" | "SMART_CASUAL" | "FORMAL" | "FESTIVE";
export type GarmentCut = "SLIM" | "REGULAR" | "RELAXED" | "TAILORED" | "STANDARD";
export type StretchLevel = "NONE" | "LOW" | "MEDIUM" | "HIGH";
export type SizeSystem = "APPAREL_ALPHA" | "FOOTWEAR_UK" | "ONE_SIZE";
export type ThirdSlotType = "FOOTWEAR" | "ACCESSORY";
export type OutfitSlot = "TOP" | "BOTTOM" | "THIRD";
export type FitOutcome =
  | "JUST_RIGHT"
  | "TOO_TIGHT"
  | "TOO_LOOSE"
  | "TOO_SHORT"
  | "TOO_LONG"
  | "NOT_TRIED";
export type ReturnReason = "SIZE" | "STYLE" | "QUALITY" | "OTHER";

export interface ProductVariantDTO {
  id: string;
  productId: string;
  sizeLabel: string;
  stockQuantity: number;
  isActive: boolean;
}

export interface SizeChartRowDTO {
  id: string;
  sizeLabel: string;
  sortOrder: number;
  garmentChestCm: number | null;
  garmentShoulderCm: number | null;
  garmentLengthCm: number | null;
  garmentWaistCm: number | null;
  garmentHipCm: number | null;
  garmentInseamCm: number | null;
  shoeSizeUk: number | null;
  footLengthCm: number | null;
  refHeightCm: number | null;
  refWeightKg: number | null;
}

export interface SizeChartDTO {
  id: string;
  code: string;
  name: string;
  brand: string;
  category: ProductCategory;
  audience: Audience;
  sizeSystem: SizeSystem;
  isSyntheticDemo: boolean;
  notes: string | null;
  rows: SizeChartRowDTO[];
}

export interface ProductSummaryDTO {
  id: string;
  slug: string;
  name: string;
  brand: string;
  description: string;
  category: ProductCategory;
  audience: Audience;
  occasions: Occasion[];
  pricePaise: number;
  compareAtPricePaise: number | null;
  images: string[];
  imageAlt: string;
  primaryColor: string;
  colorFamily: ColorFamily;
  pattern: Pattern;
  formality: Formality;
  cut: GarmentCut;
  fabric: string;
  stretchLevel: StretchLevel;
  isActive: boolean;
  isFeatured: boolean;
  demoScenarioTag: string | null;
  inStock: boolean;
  availableSizes: string[];
  variants: ProductVariantDTO[];
}

export interface ProductDetailDTO extends ProductSummaryDTO {
  sizeChart: SizeChartDTO | null;
}

export interface CatalogListResponse {
  items: ProductSummaryDTO[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  facets: {
    priceRangePaise: { min: number; max: number };
  };
}

export interface FitProfileDTO {
  heightCm: number | null;
  weightKg: number | null;
  preferredFit: PreferredFit;
  audience: Audience;
  chestCm: number | null;
  waistCm: number | null;
  hipCm: number | null;
  usualShoeSize: number | null;
  updatedAt?: string;
}

export interface MeDTO {
  id: string;
  name: string;
  email: string;
  role: Role;
  fitProfile: FitProfileDTO | null;
  cartCount: number;
}

export interface OutfitItemDTO {
  id: string;
  slot: OutfitSlot;
  productId: string;
  selectedVariantId: string | null;
  isLocked: boolean;
  product: ProductSummaryDTO;
}

export interface OutfitDTO {
  id: string;
  ownerId: string;
  isOwner: boolean;
  isSavedByMe: boolean;
  saveCount: number;
  title: string;
  audience: Audience;
  occasion: Occasion;
  budgetPaise: number;
  thirdSlotType: ThirdSlotType;
  sharingEnabled: boolean;
  shareToken: string | null;
  styleNotes: string[];
  totalPricePaise: number;
  items: OutfitItemDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface SharedOutfitDTO {
  id: string;
  title: string;
  audience: Audience;
  occasion: Occasion;
  budgetPaise: number;
  thirdSlotType: ThirdSlotType;
  styleNotes: string[];
  totalPricePaise: number;
  isSavedByMe: boolean;
  isOwner: boolean;
  items: Array<{
    slot: OutfitSlot;
    product: {
      id: string;
      slug: string;
      name: string;
      brand: string;
      category: ProductCategory;
      audience: Audience;
      occasions: Occasion[];
      pricePaise: number;
      compareAtPricePaise: number | null;
      images: string[];
      imageAlt: string;
      primaryColor: string;
      colorFamily: ColorFamily;
      pattern: Pattern;
      formality: Formality;
      cut: GarmentCut;
      fabric: string;
      isActive: boolean;
      inStock: boolean;
      availableSizes: string[];
    };
  }>;
  updatedAt: string;
}

export interface CartItemDTO {
  id: string;
  variantId: string;
  productId: string;
  productSlug: string;
  productName: string;
  brand: string;
  category: ProductCategory;
  audience: Audience;
  image: string;
  imageAlt: string;
  sizeLabel: string;
  unitPricePaise: number;
  quantity: number;
  lineTotalPaise: number;
  stockQuantity: number;
  isAvailable: boolean;
  warning: string | null;
}

export interface CartDTO {
  id: string;
  version: number;
  items: CartItemDTO[];
  itemCount: number;
  subtotalPaise: number;
  shippingPaise: number;
  totalPaise: number;
  hasIssues: boolean;
  updatedAt: string;
}

export interface FitFeedbackDTO {
  id: string;
  orderItemId: string;
  fitOutcome: FitOutcome;
  wouldReturn: boolean;
  returnReason: ReturnReason | null;
  comment: string | null;
  isSeedData: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OrderItemDTO {
  id: string;
  productId: string;
  variantId: string;
  productSlugSnapshot: string;
  productNameSnapshot: string;
  brandSnapshot: string;
  categorySnapshot: ProductCategory;
  audienceSnapshot: Audience;
  imageSnapshot: string;
  sizeSnapshot: string;
  unitPricePaiseSnapshot: number;
  quantity: number;
  lineTotalPaiseSnapshot: number;
  feedback: FitFeedbackDTO | null;
}

export interface OrderDTO {
  id: string;
  orderNumber: string;
  status: "CONFIRMED_MOCK" | "CANCELLED_MOCK";
  subtotalPaise: number;
  shippingPaise: number;
  totalPaise: number;
  currency: string;
  isMock: boolean;
  isSeedData: boolean;
  shippingName: string | null;
  shippingCity: string | null;
  shippingNote: string | null;
  items: OrderItemDTO[];
  createdAt: string;
}

export interface InsightsSizeChartAlertDTO {
  productId: string;
  productName: string;
  productSlug: string;
  brand: string;
  category: ProductCategory;
  audience?: Audience;
  totalTriedOn: number;
  severity: "high" | "medium";
  summaryReason: string;
  flaggedSizes: Array<{
    sizeLabel: string;
    triedOnCount: number;
    tooTight: number;
    tooLoose: number;
    tooShort: number;
    tooLong: number;
    justRight: number;
    tooTightPct: number;
    tooLoosePct: number;
    issueShare: number;
    reason: string;
  }>;
  allSizes: Array<{
    sizeLabel: string;
    triedOnCount: number;
    justRight: number;
    tooTight: number;
    tooLoose: number;
    tooShort: number;
    tooLong: number;
    justRightPct: number | null;
    tooTightPct: number | null;
    tooLoosePct: number | null;
    hasSufficientData: boolean;
    needsReview: boolean;
  }>;
}

export interface InsightsDTO {
  includeDemoData: boolean;
  audienceFilter: Audience | null;
  generatedAt: string;
  summary: {
    totalFeedbackResponses: number;
    triedOnFeedbackCount: number;
    justRightCount: number;
    sizingIssueCount: number;
    sizingIssueShare: number | null; // 0..1 or null when denominator is 0
    returnIntentCount: number;
    returnIntentShare: number | null;
    totalSavedOutfits: number;
    totalOrders: number;
  };
  mostSavedOutfits: Array<{
    id: string;
    title: string;
    audience: Audience;
    occasion: Occasion;
    saveCount: number;
    totalPricePaise: number;
    thumbnail: string | null;
    sharingEnabled: boolean;
    shareToken: string | null;
    isSeedData: boolean;
  }>;
  sizingIssuesByProduct: Array<{
    productId: string;
    productName: string;
    productSlug: string;
    brand: string;
    category: ProductCategory;
    audience: Audience;
    totalResponses: number;
    tooTight: number;
    tooLoose: number;
    tooShort: number;
    tooLong: number;
    justRight: number;
    notTried: number;
    totalIssues: number;
    wouldReturnCount: number;
  }>;
  sizingIssuesByCategory: Array<{
    category: ProductCategory;
    totalResponses: number;
    tooTight: number;
    tooLoose: number;
    tooShort: number;
    tooLong: number;
    totalIssues: number;
  }>;
  sizingIssuesByAudience: Array<{
    audience: Audience;
    totalResponses: number;
    tooTight: number;
    tooLoose: number;
    tooShort: number;
    tooLong: number;
    totalIssues: number;
    wouldReturnCount: number;
  }>;
  sizeChartAlerts?: InsightsSizeChartAlertDTO[];
  recentFeedback: Array<{
    id: string;
    productName: string;
    productSlug: string;
    brand: string;
    category: ProductCategory;
    audience: Audience;
    purchasedSize: string;
    fitOutcome: FitOutcome;
    wouldReturn: boolean;
    returnReason: ReturnReason | null;
    comment: string | null;
    isSeedData: boolean;
    submittedAt: string;
  }>;
}
