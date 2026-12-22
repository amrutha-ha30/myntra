import type { ProductSummaryDTO } from "@/types";

export type TryOnSlotCategory = "TOP" | "BOTTOM" | "FOOTWEAR";

export type TryOnCapabilityStatus = "available" | "unavailable";

export interface TryOnCategoryCapability {
  category: TryOnSlotCategory;
  label: string;
  subtitle: string;
  status: TryOnCapabilityStatus;
  supported: boolean;
  badgeLabel: string;
  providerLabel: string;
  statusMessage: string;
}

export const TRYON_SLOT_ORDER: readonly TryOnSlotCategory[] = [
  "TOP",
  "BOTTOM",
  "FOOTWEAR",
] as const;

export const TRYON_CATEGORY_CAPABILITIES: Record<
  TryOnSlotCategory,
  TryOnCategoryCapability
> = {
  TOP: {
    category: "TOP",
    label: "TOP",
    subtitle: "Upper-body garments",
    status: "available",
    supported: true,
    badgeLabel: "Try-On Ready",
    providerLabel: "yisol/IDM-VTON (TOP only) · amna-mumtaz/fastfit (full outfit)",
    statusMessage:
      "Supported individually by yisol/IDM-VTON and together with bottom/footwear by FastFit-MR-1024 (amna-mumtaz/fastfit).",
  },
  BOTTOM: {
    category: "BOTTOM",
    label: "BOTTOM",
    subtitle: "Lower-body garments",
    status: "available",
    supported: true,
    badgeLabel: "Try-On Ready",
    providerLabel: "amna-mumtaz/fastfit (FastFit-MR-1024)",
    statusMessage:
      "Supported via the free FastFit-MR-1024 ZeroGPU Space (amna-mumtaz/fastfit) with DWPose + DensePose + SCHP parsing.",
  },
  FOOTWEAR: {
    category: "FOOTWEAR",
    label: "FOOTWEAR",
    subtitle: "Shoes & sandals",
    status: "available",
    supported: true,
    badgeLabel: "Try-On Ready",
    providerLabel: "amna-mumtaz/fastfit (FastFit-MR-1024)",
    statusMessage:
      "Supported via the free FastFit-MR-1024 ZeroGPU Space (amna-mumtaz/fastfit) as part of multi-reference outfit generation.",
  },
};

export type TryOnSelectionMap = Record<TryOnSlotCategory, string>;

export type TryOnGenerationMode = "full_outfit" | "multi_category" | "single_top" | "none";

export function resolveTryOnGenerationMode(selections: TryOnSelectionMap): TryOnGenerationMode {
  const hasTop = Boolean(selections.TOP);
  const hasBottom = Boolean(selections.BOTTOM);
  const hasFootwear = Boolean(selections.FOOTWEAR);

  if (hasTop && hasBottom && hasFootwear) return "full_outfit";
  if (hasBottom || hasFootwear) return "multi_category";
  if (hasTop) return "single_top";
  return "none";
}

export function getSelectableTryOnProducts(
  catalog: readonly ProductSummaryDTO[],
  category: TryOnSlotCategory,
): ProductSummaryDTO[] {
  return catalog.filter((product) => product.isActive && product.category === category);
}

export function buildInitialTryOnSelections(
  catalog: readonly ProductSummaryDTO[],
): TryOnSelectionMap {
  return {
    TOP: getSelectableTryOnProducts(catalog, "TOP")[0]?.id ?? "",
    BOTTOM: getSelectableTryOnProducts(catalog, "BOTTOM")[0]?.id ?? "",
    FOOTWEAR: getSelectableTryOnProducts(catalog, "FOOTWEAR")[0]?.id ?? "",
  };
}

export function computeSelectedOutfitTotalPaise(
  selectedProducts: ReadonlyArray<ProductSummaryDTO | null | undefined>,
): number {
  return selectedProducts.reduce(
    (sum, product) => sum + (product ? product.pricePaise : 0),
    0,
  );
}
