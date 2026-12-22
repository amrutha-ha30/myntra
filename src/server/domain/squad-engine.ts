import type {
  Audience,
  ColorFamily,
  Formality,
  Occasion,
  OutfitSlot,
  Pattern,
  PreferredFit,
  ProductCategory,
  ProductDetailDTO,
} from "@/types";
import { isAudienceCompatible } from "@/lib/constants";
import { recommendFit } from "@/server/domain/fit-engine";

export interface SquadFitInputs {
  preferredFit: PreferredFit;
  sizeLabel?: string | null;
  heightCm?: number | null;
  weightKg?: number | null;
  chestCm?: number | null;
  waistCm?: number | null;
  hipCm?: number | null;
  usualShoeSize?: number | null;
}

export interface SquadStyleItem {
  slot: OutfitSlot;
  productId: string;
  productName: string;
  brand: string;
  category: ProductCategory;
  colorFamily: ColorFamily;
  primaryColor: string;
  pattern: Pattern;
  formality: Formality;
  pricePaise: number;
  variantId?: string | null;
  isLocked?: boolean;
}

export interface SquadHarmonyParticipantInput {
  participantId: string;
  displayName: string;
  roleLabel: string;
  audience: Audience;
  budgetPaise: number;
  items: SquadStyleItem[];
}

export interface IndividualHarmonyScore {
  participantId: string;
  displayName: string;
  roleLabel: string;
  score: number;
  paletteMatches: number;
  totalItems: number;
  totalPricePaise: number;
  withinBudget: boolean;
  issues: string[];
  suggestions: string[];
}

export interface GroupHarmonyReport {
  overallScore: number; // 0..100
  label: "Iconic Sync" | "Well Coordinated" | "Needs a Few Tweaks" | "Clashing Palette" | "Waiting for Outfits";
  breakdown: {
    paletteAlignment: number; // 0..35
    colorCoordination: number; // 0..25
    completeness: number; // 0..20
    varietyAndClashFree: number; // 0..20
  };
  individualScores: IndividualHarmonyScore[];
  duplicateProducts: Array<{ productId: string; productName: string; count: number }>;
  duplicateOutfitCount: number;
  clashes: string[];
  suggestions: string[];
  methodologyNote: string;
}

const COLOR_HARMONY_STRONG: Array<[ColorFamily, ColorFamily]> = [
  ["WHITE_CREAM", "BLUE_NAVY"],
  ["WHITE_CREAM", "BLACK_CHARCOAL"],
  ["WHITE_CREAM", "NEUTRAL"],
  ["WHITE_CREAM", "EARTH_BROWN"],
  ["WHITE_CREAM", "GREEN_OLIVE"],
  ["WHITE_CREAM", "PINK_MAROON"],
  ["WHITE_CREAM", "FESTIVE_GOLD"],
  ["WHITE_CREAM", "PASTEL"],
  ["NEUTRAL", "BLUE_NAVY"],
  ["NEUTRAL", "BLACK_CHARCOAL"],
  ["NEUTRAL", "EARTH_BROWN"],
  ["NEUTRAL", "GREEN_OLIVE"],
  ["NEUTRAL", "PINK_MAROON"],
  ["NEUTRAL", "PASTEL"],
  ["NEUTRAL", "FESTIVE_GOLD"],
  ["BLACK_CHARCOAL", "BLUE_NAVY"],
  ["BLACK_CHARCOAL", "PINK_MAROON"],
  ["BLACK_CHARCOAL", "FESTIVE_GOLD"],
  ["BLUE_NAVY", "EARTH_BROWN"],
  ["BLUE_NAVY", "PASTEL"],
  ["PINK_MAROON", "FESTIVE_GOLD"],
  ["GREEN_OLIVE", "EARTH_BROWN"],
  ["GREEN_OLIVE", "FESTIVE_GOLD"],
];

const STRONG_PAIR_SET = new Set(
  COLOR_HARMONY_STRONG.flatMap(([a, b]) => [`${a}:${b}`, `${b}:${a}`]),
);

function isNeutralBridge(cf: ColorFamily): boolean {
  return cf === "WHITE_CREAM" || cf === "NEUTRAL" || cf === "BLACK_CHARCOAL";
}

function isPaletteMatch(cf: ColorFamily, palette: readonly ColorFamily[]): boolean {
  if (palette.length === 0) return true;
  if (palette.includes(cf)) return true;
  if (isNeutralBridge(cf)) return true;
  return false;
}

function pairColorScore(a: ColorFamily, b: ColorFamily): number {
  if (a === b) return isNeutralBridge(a) ? 3 : 3.5;
  if (STRONG_PAIR_SET.has(`${a}:${b}`)) return 4;
  if (isNeutralBridge(a) || isNeutralBridge(b)) return 3;
  return 1;
}

function isBoldClash(a: ColorFamily, b: ColorFamily): boolean {
  if (a === b || isNeutralBridge(a) || isNeutralBridge(b)) return false;
  if (STRONG_PAIR_SET.has(`${a}:${b}`)) return false;
  // Unpaired strong hues (e.g. GREEN_OLIVE vs PINK_MAROON outside palette, BLUE_NAVY vs PINK_MAROON)
  return true;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function scoreGroupHarmony(
  participants: readonly SquadHarmonyParticipantInput[],
  palette: readonly ColorFamily[],
): GroupHarmonyReport {
  const methodologyNote =
    "Transparent rule-based score (0–100): Palette alignment (35), internal color coordination (25), outfit completeness (20), and duplicate/clash avoidance (20). Not an AI model.";

  if (participants.length === 0) {
    return {
      overallScore: 0,
      label: "Waiting for Outfits",
      breakdown: {
        paletteAlignment: 0,
        colorCoordination: 0,
        completeness: 0,
        varietyAndClashFree: 0,
      },
      individualScores: [],
      duplicateProducts: [],
      duplicateOutfitCount: 0,
      clashes: [],
      suggestions: ["Invite friends or family to join the lobby, then click Style Everyone."],
      methodologyNote,
    };
  }

  const totalExpectedSlots = participants.length * 3;
  let totalFilledSlots = 0;
  let totalPaletteCredits = 0;
  let totalItemsCount = 0;
  let sumInternalCoordRatio = 0;
  let participantsWithPairs = 0;

  const productUsage = new Map<string, { name: string; count: number; slots: Set<OutfitSlot> }>();
  const outfitSignatureCount = new Map<string, number>();
  const individualScores: IndividualHarmonyScore[] = [];
  const clashes: string[] = [];
  const globalSuggestions: string[] = [];

  for (const p of participants) {
    totalFilledSlots += Math.min(3, p.items.length);
    let pPaletteMatches = 0;
    const pIssues: string[] = [];
    const pSuggestions: string[] = [];
    const pTotalPrice = p.items.reduce((s, i) => s + i.pricePaise, 0);
    const withinBudget = pTotalPrice <= p.budgetPaise;

    if (p.items.length < 3) {
      pIssues.push(`Outfit incomplete (${p.items.length}/3 pieces selected).`);
      pSuggestions.push("Add the missing piece to boost your group harmony score.");
    }
    if (!withinBudget) {
      pIssues.push("Exceeds personal budget.");
      pSuggestions.push("Swap a piece for a lower-priced matching option.");
    }

    for (const item of p.items) {
      totalItemsCount += 1;
      const inPal = isPaletteMatch(item.colorFamily, palette);
      if (palette.includes(item.colorFamily)) {
        totalPaletteCredits += 1;
        pPaletteMatches += 1;
      } else if (isNeutralBridge(item.colorFamily)) {
        totalPaletteCredits += 0.8;
        pPaletteMatches += 1;
      } else if (!inPal) {
        pIssues.push(`${item.productName} (${item.primaryColor}) is outside the room palette.`);
        pSuggestions.push(
          `Swap ${item.slot.toLowerCase()} to a ${palette.map((c) => c.replace(/_/g, " ").toLowerCase()).join(" / ")} tone.`,
        );
      }

      const prev = productUsage.get(item.productId);
      if (prev) {
        prev.count += 1;
        prev.slots.add(item.slot);
      } else {
        productUsage.set(item.productId, {
          name: item.productName,
          count: 1,
          slots: new Set([item.slot]),
        });
      }
    }

    if (p.items.length >= 2) {
      participantsWithPairs += 1;
      let pairSum = 0;
      let pairCount = 0;
      for (let i = 0; i < p.items.length; i++) {
        for (let j = i + 1; j < p.items.length; j++) {
          const a = p.items[i]!;
          const b = p.items[j]!;
          pairSum += pairColorScore(a.colorFamily, b.colorFamily) / 4;
          pairCount += 1;
          if (isBoldClash(a.colorFamily, b.colorFamily) && !(palette.includes(a.colorFamily) && palette.includes(b.colorFamily))) {
            const msg = `${p.displayName}: ${a.primaryColor} & ${b.primaryColor} may clash outside the palette.`;
            if (!clashes.includes(msg)) clashes.push(msg);
            pIssues.push(`${a.primaryColor} & ${b.primaryColor} contrast strongly.`);
          }
        }
      }
      sumInternalCoordRatio += pairCount > 0 ? pairSum / pairCount : 0;
    }

    if (p.items.length === 3) {
      const sig = [...p.items]
        .sort((a, b) => a.slot.localeCompare(b.slot))
        .map((i) => i.productId)
        .join("|");
      outfitSignatureCount.set(sig, (outfitSignatureCount.get(sig) ?? 0) + 1);
    }

    const pPaletteRatio = p.items.length > 0 ? pPaletteMatches / p.items.length : 0;
    const pCompletenessRatio = Math.min(3, p.items.length) / 3;
    const pBudgetScore = p.items.length === 0 ? 0 : withinBudget ? 1 : 0.4;
    const pClashPenalty = clashes.filter((c) => c.startsWith(`${p.displayName}:`)).length * 10;
    const pScore = clamp(
      Math.round(pPaletteRatio * 45 + pCompletenessRatio * 35 + pBudgetScore * 20 - pClashPenalty),
      0,
      100,
    );

    individualScores.push({
      participantId: p.participantId,
      displayName: p.displayName,
      roleLabel: p.roleLabel,
      score: pScore,
      paletteMatches: pPaletteMatches,
      totalItems: p.items.length,
      totalPricePaise: pTotalPrice,
      withinBudget,
      issues: pIssues.slice(0, 3),
      suggestions: pSuggestions.slice(0, 2),
    });
  }

  // Check duplicates across participants
  const duplicateProducts: GroupHarmonyReport["duplicateProducts"] = [];
  let dupTopPenalty = 0;
  for (const [productId, info] of productUsage.entries()) {
    if (info.count > 1) {
      duplicateProducts.push({ productId, productName: info.name, count: info.count });
      if (info.slots.has("TOP")) {
        dupTopPenalty += (info.count - 1) * 4;
      } else {
        dupTopPenalty += (info.count - 1) * 2;
      }
    }
  }

  let duplicateOutfitCount = 0;
  for (const count of outfitSignatureCount.values()) {
    if (count > 1) duplicateOutfitCount += count - 1;
  }

  if (totalFilledSlots === 0) {
    return {
      overallScore: 0,
      label: "Waiting for Outfits",
      breakdown: {
        paletteAlignment: 0,
        colorCoordination: 0,
        completeness: 0,
        varietyAndClashFree: 0,
      },
      individualScores,
      duplicateProducts: [],
      duplicateOutfitCount: 0,
      clashes: [],
      suggestions: ["Click Style Everyone once your squad joins to generate coordinated outfits."],
      methodologyNote,
    };
  }

  const paletteAlignment = clamp(
    Math.round((totalItemsCount > 0 ? totalPaletteCredits / totalItemsCount : 0) * 35),
    0,
    35,
  );
  const colorCoordination = clamp(
    Math.round((participantsWithPairs > 0 ? sumInternalCoordRatio / participantsWithPairs : 0) * 25),
    0,
    25,
  );
  const completeness = clamp(
    Math.round((totalFilledSlots / totalExpectedSlots) * 20),
    0,
    20,
  );
  const varietyPenalty = dupTopPenalty + duplicateOutfitCount * 6 + clashes.length * 4;
  const varietyAndClashFree = clamp(20 - varietyPenalty, 0, 20);

  const overallScore = clamp(
    paletteAlignment + colorCoordination + completeness + varietyAndClashFree,
    0,
    100,
  );

  const label: GroupHarmonyReport["label"] =
    overallScore >= 85
      ? "Iconic Sync"
      : overallScore >= 70
        ? "Well Coordinated"
        : overallScore >= 50
          ? "Needs a Few Tweaks"
          : "Clashing Palette";

  if (duplicateProducts.length > 0) {
    globalSuggestions.push(
      `Swap duplicate piece "${duplicateProducts[0]!.productName}" for an alternative to increase group variety.`,
    );
  }
  if (clashes.length > 0) {
    globalSuggestions.push(clashes[0]!);
  }
  if (paletteAlignment < 28 && palette.length > 0) {
    globalSuggestions.push(
      `Swap off-palette pieces toward ${palette.map((c) => c.replace(/_/g, " ").toLowerCase()).join(", ")} tones.`,
    );
  }
  if (completeness < 20) {
    globalSuggestions.push("Fill every missing Top, Bottom, and Third slot to reach 100% completeness.");
  }
  if (globalSuggestions.length === 0) {
    globalSuggestions.push("Every participant is coordinated with the room palette and has a distinct look.");
  }

  return {
    overallScore,
    label,
    breakdown: {
      paletteAlignment,
      colorCoordination,
      completeness,
      varietyAndClashFree,
    },
    individualScores,
    duplicateProducts,
    duplicateOutfitCount,
    clashes: clashes.slice(0, 5),
    suggestions: globalSuggestions.slice(0, 4),
    methodologyNote,
  };
}

export interface SquadStylerParticipant {
  id: string;
  displayName: string;
  audience: Audience;
  budgetPaise: number;
  fit: SquadFitInputs;
  lockedItems?: Array<{
    slot: OutfitSlot;
    productId: string;
    variantId: string | null;
  }>;
}

export interface SquadStyleSelection {
  participantId: string;
  items: Array<{
    slot: OutfitSlot;
    productId: string;
    variantId: string | null;
    isLocked: boolean;
  }>;
  totalPricePaise: number;
  withinBudget: boolean;
}

function pickBestInStockVariant(
  product: ProductDetailDTO,
  fit: SquadFitInputs,
): { id: string; sizeLabel: string } | null {
  const inStock = product.variants.filter((v) => v.isActive && v.stockQuantity > 0);
  if (inStock.length === 0) return null;

  if (product.category === "ACCESSORY") {
    const one = inStock.find((v) => v.sizeLabel === "ONE_SIZE") ?? inStock[0]!;
    return { id: one.id, sizeLabel: one.sizeLabel };
  }

  // Direct size preference match first (e.g., participant explicitly picked "M" or "8Y" or "K3")
  if (fit.sizeLabel) {
    const direct = inStock.find((v) => v.sizeLabel.toUpperCase() === fit.sizeLabel!.toUpperCase());
    if (direct) return { id: direct.id, sizeLabel: direct.sizeLabel };
  }

  // Reuse existing deterministic Fit Engine!
  const rec = recommendFit(
    {
      id: product.id,
      name: product.name,
      brand: product.brand,
      category: product.category,
      audience: product.audience,
      cut: product.cut,
      stretchLevel: product.stretchLevel,
      sizeChart: product.sizeChart,
      variants: product.variants,
    },
    {
      preferredFit: fit.preferredFit,
      audience: product.audience,
      heightCm: fit.heightCm,
      weightKg: fit.weightKg,
      chestCm: fit.chestCm,
      waistCm: fit.waistCm,
      hipCm: fit.hipCm,
      usualShoeSize: fit.usualShoeSize,
    },
  );

  if (rec.recommendedVariantId && !rec.isOutOfStock) {
    const v = inStock.find((x) => x.id === rec.recommendedVariantId);
    if (v) return { id: v.id, sizeLabel: v.sizeLabel };
  }

  // Fallback to a middle in-stock variant only if fit profile was empty/unmatched
  const mid = inStock[Math.floor(inStock.length / 2)] ?? inStock[0]!;
  return { id: mid.id, sizeLabel: mid.sizeLabel };
}

/**
 * Generates one coordinated, in-stock, audience-compatible, budget-aware
 * wedding outfit per participant using existing Fit Engine & palette rules.
 */
export function styleEveryone(args: {
  participants: readonly SquadStylerParticipant[];
  palette: readonly ColorFamily[];
  occasion: Occasion;
  catalog: readonly ProductDetailDTO[];
}): SquadStyleSelection[] {
  const { participants, palette, occasion, catalog } = args;
  const usedProductIds = new Map<string, number>();
  const usedOutfitSignatures = new Set<string>();
  const results: SquadStyleSelection[] = [];

  for (const p of participants) {
    const compatible = catalog.filter(
      (prod) =>
        prod.isActive &&
        isAudienceCompatible(prod.audience, p.audience) &&
        prod.variants.some((v) => v.isActive && v.stockQuantity > 0),
    );

    const preferOccasion = (list: ProductDetailDTO[]) => {
      const matched = list.filter(
        (x) => x.occasions.includes(occasion) || (occasion === "ETHNIC" && x.occasions.includes("PARTY")),
      );
      return matched.length > 0 ? matched : list;
    };

    const lockedBySlot = new Map(
      (p.lockedItems ?? []).map((li) => [li.slot, li]),
    );

    const resolvePool = (slot: OutfitSlot, cats: ProductCategory[]) => {
      const locked = lockedBySlot.get(slot);
      if (locked) {
        const prod = catalog.find((x) => x.id === locked.productId);
        if (prod) {
          return [{ prod, variantId: locked.variantId ?? pickBestInStockVariant(prod, p.fit)?.id ?? null, isLocked: true }];
        }
      }
      const pool = preferOccasion(compatible.filter((x) => cats.includes(x.category)));
      // Keep only items that have an in-stock variant matching sizeLabel if supplied (or fallback gracefully)
      const withVariant = pool
        .map((prod) => ({
          prod,
          variantId: pickBestInStockVariant(prod, p.fit)?.id ?? null,
          isLocked: false,
        }))
        .filter((x) => x.variantId !== null);
      return withVariant;
    };

    const tops = resolvePool("TOP", ["TOP"]);
    const bottoms = resolvePool("BOTTOM", ["BOTTOM"]);
    const thirds = resolvePool("THIRD", ["FOOTWEAR", "ACCESSORY"]);

    if (tops.length === 0 || bottoms.length === 0 || thirds.length === 0) {
      results.push({
        participantId: p.id,
        items: [],
        totalPricePaise: 0,
        withinBudget: true,
      });
      continue;
    }

    let bestInBudget: {
      score: number;
      items: SquadStyleSelection["items"];
      total: number;
      sig: string;
    } | null = null;
    let bestAny: {
      score: number;
      items: SquadStyleSelection["items"];
      total: number;
      sig: string;
    } | null = null;

    for (const t of tops) {
      for (const b of bottoms) {
        for (const th of thirds) {
          const total = t.prod.pricePaise + b.prod.pricePaise + th.prod.pricePaise;
          const sig = `${t.prod.id}|${b.prod.id}|${th.prod.id}`;

          let score = 0;
          // Palette alignment
          for (const item of [t.prod, b.prod, th.prod]) {
            if (palette.includes(item.colorFamily)) score += 14;
            else if (isNeutralBridge(item.colorFamily)) score += 10;
            else score -= 4;
          }

          // Internal color harmony
          score += pairColorScore(t.prod.colorFamily, b.prod.colorFamily) * 3;
          score += pairColorScore(t.prod.colorFamily, th.prod.colorFamily) * 2;
          score += pairColorScore(b.prod.colorFamily, th.prod.colorFamily) * 1.5;

          // Ethnic / festive bonus
          if (occasion === "ETHNIC") {
            if (t.prod.occasions.includes("ETHNIC")) score += 6;
            if (b.prod.occasions.includes("ETHNIC")) score += 4;
            if (th.prod.occasions.includes("ETHNIC")) score += 4;
          }

          // Diversity across the squad (avoid duplicate outfits and duplicate hero tops!)
          if (usedOutfitSignatures.has(sig)) score -= 35;
          score -= (usedProductIds.get(t.prod.id) ?? 0) * 16;
          score -= (usedProductIds.get(b.prod.id) ?? 0) * 6;
          score -= (usedProductIds.get(th.prod.id) ?? 0) * 4;

          // Reward explicit size match slightly when participant gave sizeLabel
          if (p.fit.sizeLabel) {
            const topVar = t.prod.variants.find((v) => v.id === t.variantId);
            if (topVar?.sizeLabel.toUpperCase() === p.fit.sizeLabel.toUpperCase()) score += 5;
          }

          const candidate = {
            score,
            total,
            sig,
            items: [
              { slot: "TOP" as const, productId: t.prod.id, variantId: t.variantId, isLocked: t.isLocked },
              { slot: "BOTTOM" as const, productId: b.prod.id, variantId: b.variantId, isLocked: b.isLocked },
              { slot: "THIRD" as const, productId: th.prod.id, variantId: th.variantId, isLocked: th.isLocked },
            ],
          };

          if (!bestAny || candidate.total < bestAny.total || (candidate.total === bestAny.total && candidate.score > bestAny.score)) {
            bestAny = candidate;
          }

          if (total <= p.budgetPaise) {
            if (
              !bestInBudget ||
              candidate.score > bestInBudget.score ||
              (candidate.score === bestInBudget.score && candidate.total < bestInBudget.total)
            ) {
              bestInBudget = candidate;
            }
          }
        }
      }
    }

    const chosen = bestInBudget ?? bestAny!;
    usedOutfitSignatures.add(chosen.sig);
    for (const item of chosen.items) {
      usedProductIds.set(item.productId, (usedProductIds.get(item.productId) ?? 0) + 1);
    }

    results.push({
      participantId: p.id,
      items: chosen.items,
      totalPricePaise: chosen.total,
      withinBudget: chosen.total <= p.budgetPaise,
    });
  }

  return results;
}
