import { DEFAULT_OUTFIT_BUDGET_PAISE, DRAFT_SCHEMA_VERSION, DRAFT_STORAGE_KEY } from "@/lib/constants";
import { OutfitDraftSchema, type OutfitDraft } from "@/schemas";
import type { Occasion, OutfitSlot, ThirdSlotType } from "@/types";

export function createEmptyDraft(overrides?: Partial<OutfitDraft>): OutfitDraft {
  return {
    version: DRAFT_SCHEMA_VERSION,
    audience: overrides?.audience ?? "MEN",
    occasion: overrides?.occasion ?? "OFFICE",
    budgetPaise: overrides?.budgetPaise ?? DEFAULT_OUTFIT_BUDGET_PAISE,
    thirdSlotType: overrides?.thirdSlotType ?? "ACCESSORY",
    title: overrides?.title ?? "",
    items: overrides?.items ?? {
      TOP: null,
      BOTTOM: null,
      THIRD: null,
    },
    sourceOutfitId: overrides?.sourceOutfitId ?? null,
    updatedAt: new Date().toISOString(),
  };
}

export function loadOutfitDraft(): OutfitDraft {
  if (typeof window === "undefined") return createEmptyDraft();
  try {
    const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return createEmptyDraft();
    const parsedJson = JSON.parse(raw);
    const validated = OutfitDraftSchema.safeParse(parsedJson);
    if (validated.success) return validated.data;
    return createEmptyDraft();
  } catch {
    return createEmptyDraft();
  }
}

export function saveOutfitDraft(draft: OutfitDraft): void {
  if (typeof window === "undefined") return;
  try {
    const next: OutfitDraft = {
      ...draft,
      version: DRAFT_SCHEMA_VERSION,
      updatedAt: new Date().toISOString(),
    };
    window.sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota/privacy mode failures
  }
}

export function clearOutfitDraft(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function setDraftSlotProduct(params: {
  slot: OutfitSlot;
  productId: string;
  selectedVariantId?: string | null;
  thirdSlotType?: ThirdSlotType;
  occasion?: Occasion;
}): OutfitDraft {
  const current = loadOutfitDraft();
  const next: OutfitDraft = {
    ...current,
    occasion: params.occasion ?? current.occasion,
    thirdSlotType: params.thirdSlotType ?? current.thirdSlotType,
    items: {
      ...current.items,
      [params.slot]: {
        productId: params.productId,
        selectedVariantId: params.selectedVariantId ?? null,
        isLocked: current.items[params.slot]?.isLocked ?? false,
      },
    },
    updatedAt: new Date().toISOString(),
  };
  saveOutfitDraft(next);
  return next;
}
