import type {
  Audience,
  ColorFamily,
  Formality,
  Occasion,
  OutfitSlot,
  Pattern,
  ProductCategory,
  ThirdSlotType,
} from "@/types";
import { formatINR } from "@/lib/currency";
import { isAudienceCompatible } from "@/lib/constants";

/**
 * Pure, deterministic, non-AI Lock & Remix Outfit Engine.
 * Enumerates feasible combinations from the small curated catalog after hard filtering,
 * ranks them using documented compatibility rules (not objective fashion truth),
 * and produces truthful explanation strings derived strictly from the rules that fired.
 */

export interface OutfitEngineProduct {
  id: string;
  name: string;
  brand: string;
  category: ProductCategory;
  audience?: Audience;
  occasions: Occasion[];
  pricePaise: number;
  colorFamily: ColorFamily;
  pattern: Pattern;
  formality: Formality;
  isActive: boolean;
  variants: Array<{
    id: string;
    sizeLabel: string;
    stockQuantity: number;
    isActive: boolean;
  }>;
}

export interface OutfitEngineSelection {
  slot: OutfitSlot;
  productId: string;
  selectedVariantId?: string | null;
  isLocked: boolean;
}

export interface OutfitEngineInput {
  catalog: OutfitEngineProduct[];
  audience?: Audience;
  occasion: Occasion;
  budgetPaise: number;
  thirdSlotType: ThirdSlotType;
  currentItems: OutfitEngineSelection[];
  excludedCombinationKeys?: string[];
  mode: "INITIAL" | "REMIX";
  preferredSizeBySlot?: Partial<Record<OutfitSlot, string>>;
}

export interface SuggestedSlotItem {
  slot: OutfitSlot;
  productId: string;
  selectedVariantId: string | null;
  isLocked: boolean;
}

export interface OutfitEngineResult {
  status: "MATCH" | "ONLY_CURRENT_VALID" | "CONFLICT" | "NO_MATCH";
  combinationKey: string | null;
  items: SuggestedSlotItem[] | null;
  totalPricePaise: number | null;
  remainingBudgetPaise: number | null;
  score: number | null;
  explanations: string[];
  totalFeasibleCount: number;
  alternativeCount: number;
  conflictSlot: OutfitSlot | null;
  message: string;
  suggestions: string[];
}

// Curated demo compatibility table: color family pairs (symmetric lookup).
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

const FORMALITY_RANK: Record<Formality, number> = {
  CASUAL: 1,
  SMART_CASUAL: 2,
  FORMAL: 3,
  FESTIVE: 4,
};

function isNeutralFamily(cf: ColorFamily): boolean {
  return cf === "NEUTRAL" || cf === "WHITE_CREAM" || cf === "BLACK_CHARCOAL";
}

function pairColorScore(a: ColorFamily, b: ColorFamily): number {
  if (a === b) {
    return isNeutralFamily(a) ? 3 : 2;
  }
  if (STRONG_PAIR_SET.has(`${a}:${b}`)) return 4;
  if (isNeutralFamily(a) || isNeutralFamily(b)) return 3;
  return 1;
}

function isBusyPattern(p: Pattern): boolean {
  return p === "PRINT" || p === "CHECK" || p === "STRIPE" || p === "EMBROIDERED";
}

export function buildCombinationKey(topId: string, bottomId: string, thirdId: string): string {
  return `${topId}|${bottomId}|${thirdId}`;
}

function hasUsableVariant(
  product: OutfitEngineProduct,
  lockedVariantId?: string | null,
  preferredSize?: string,
): { ok: boolean; variantId: string | null; reason?: string } {
  const activeInStock = product.variants.filter((v) => v.isActive && v.stockQuantity > 0);
  if (lockedVariantId) {
    const locked = product.variants.find((v) => v.id === lockedVariantId);
    if (!locked || !locked.isActive || locked.stockQuantity <= 0) {
      return {
        ok: false,
        variantId: lockedVariantId,
        reason: `The locked size for "${product.name}" is out of stock or unavailable.`,
      };
    }
    return { ok: true, variantId: locked.id };
  }
  if (activeInStock.length === 0) {
    return {
      ok: false,
      variantId: null,
      reason: `"${product.name}" is currently out of stock.`,
    };
  }
  if (preferredSize) {
    const matched = activeInStock.find((v) => v.sizeLabel === preferredSize);
    if (!matched) {
      return {
        ok: false,
        variantId: null,
        reason: `"${product.name}" is unavailable in size ${preferredSize}.`,
      };
    }
    return { ok: true, variantId: matched.id };
  }
  // Keep variant unselected if shopper hasn't picked one, so we never silently guess apparel sizes.
  const oneSize = activeInStock.find((v) => v.sizeLabel === "ONE_SIZE");
  return { ok: true, variantId: oneSize ? oneSize.id : null };
}

function scoreCombination(
  top: OutfitEngineProduct,
  bottom: OutfitEngineProduct,
  third: OutfitEngineProduct,
  occasion: Occasion,
  budgetPaise: number,
): { score: number; explanations: string[] } {
  const explanations: string[] = [];
  let score = 0;

  // 1. Color-family compatibility (max 12 pts)
  const tbColor = pairColorScore(top.colorFamily, bottom.colorFamily);
  const ttColor = pairColorScore(top.colorFamily, third.colorFamily);
  const btColor = pairColorScore(bottom.colorFamily, third.colorFamily);
  const colorScore = tbColor + ttColor + btColor;
  score += colorScore;

  if (isNeutralFamily(bottom.colorFamily) && isBusyPattern(top.pattern)) {
    explanations.push(`Neutral bottoms balance the ${top.pattern.toLowerCase()} top.`);
  } else if (tbColor >= 4) {
    explanations.push("Top and bottom color families pair cleanly in our curated palette.");
  } else if (colorScore >= 9) {
    explanations.push("All three color families stay cohesive together.");
  }

  // 2. Formality compatibility (max 10 pts)
  const fTop = FORMALITY_RANK[top.formality];
  const fBottom = FORMALITY_RANK[bottom.formality];
  const fThird = FORMALITY_RANK[third.formality];
  const maxSpread = Math.max(fTop, fBottom, fThird) - Math.min(fTop, fBottom, fThird);
  if (maxSpread === 0) {
    score += 10;
    explanations.push(`Consistent ${top.formality.replace("_", " ").toLowerCase()} formality across all three pieces.`);
  } else if (maxSpread === 1) {
    score += 7;
  } else {
    score += 2;
  }

  // 3. Pattern balance (max 6 pts)
  const busyCount = [top, bottom, third].filter((p) => isBusyPattern(p.pattern)).length;
  if (busyCount <= 1) {
    score += 6;
    if (busyCount === 1) {
      explanations.push("One statement pattern is anchored by solid or textured pieces.");
    } else {
      explanations.push("Solid and textured pieces keep the look clean and versatile.");
    }
  } else if (busyCount === 2) {
    score += 3;
  } else {
    score += 0;
  }

  // 4. Occasion & budget rule-derived explanations
  explanations.push(`All three pieces match your ${occasion.toLowerCase()} occasion.`);
  const totalPrice = top.pricePaise + bottom.pricePaise + third.pricePaise;
  const remaining = budgetPaise - totalPrice;
  if (remaining > 0) {
    explanations.push(`This combination leaves ${formatINR(remaining)} within your budget.`);
  } else {
    explanations.push("This combination hits your exact budget.");
  }

  return { score, explanations: explanations.slice(0, 5) };
}

export function suggestOutfit(input: OutfitEngineInput): OutfitEngineResult {
  const {
    catalog,
    audience,
    occasion,
    budgetPaise,
    thirdSlotType,
    currentItems,
    excludedCombinationKeys = [],
    mode,
    preferredSizeBySlot,
  } = input;

  const byId = new Map(catalog.map((p) => [p.id, p]));
  const currentBySlot = new Map<OutfitSlot, OutfitEngineSelection>(
    currentItems.map((i) => [i.slot, i]),
  );

  // 1. Validate locked selections against hard constraints first.
  const lockedProducts: Partial<Record<OutfitSlot, OutfitEngineProduct>> = {};
  const lockedVariantIds: Partial<Record<OutfitSlot, string | null>> = {};

  for (const slot of ["TOP", "BOTTOM", "THIRD"] as OutfitSlot[]) {
    const sel = currentBySlot.get(slot);
    if (!sel || !sel.isLocked) continue;

    const product = byId.get(sel.productId);
    const expectedCategory: ProductCategory =
      slot === "TOP" ? "TOP" : slot === "BOTTOM" ? "BOTTOM" : thirdSlotType;

    if (!product || !product.isActive) {
      return {
        status: "CONFLICT",
        combinationKey: null,
        items: null,
        totalPricePaise: null,
        remainingBudgetPaise: null,
        score: null,
        explanations: [],
        totalFeasibleCount: 0,
        alternativeCount: 0,
        conflictSlot: slot,
        message: `The locked ${slot.toLowerCase()} item is no longer active or available.`,
        suggestions: [`Unlock the ${slot.toLowerCase()} slot and replace it with an active item.`],
      };
    }

    if (product.category !== expectedCategory) {
      return {
        status: "CONFLICT",
        combinationKey: null,
        items: null,
        totalPricePaise: null,
        remainingBudgetPaise: null,
        score: null,
        explanations: [],
        totalFeasibleCount: 0,
        alternativeCount: 0,
        conflictSlot: slot,
        message: `Locked "${product.name}" does not match the ${expectedCategory.toLowerCase()} slot.`,
        suggestions: [
          `Switch the third slot back to ${product.category.toLowerCase()} or unlock the ${slot.toLowerCase()} slot.`,
        ],
      };
    }

    if (!product.occasions.includes(occasion)) {
      return {
        status: "CONFLICT",
        combinationKey: null,
        items: null,
        totalPricePaise: null,
        remainingBudgetPaise: null,
        score: null,
        explanations: [],
        totalFeasibleCount: 0,
        alternativeCount: 0,
        conflictSlot: slot,
        message: `Locked "${product.name}" is not tagged for the ${occasion.toLowerCase()} occasion.`,
        suggestions: [
          `Change the occasion to ${product.occasions.map((o) => o.toLowerCase()).join(" or ")}, or unlock "${product.name}".`,
        ],
      };
    }

    if (audience && product.audience && !isAudienceCompatible(product.audience, audience)) {
      return {
        status: "CONFLICT",
        combinationKey: null,
        items: null,
        totalPricePaise: null,
        remainingBudgetPaise: null,
        score: null,
        explanations: [],
        totalFeasibleCount: 0,
        alternativeCount: 0,
        conflictSlot: slot,
        message: `Locked "${product.name}" belongs to ${product.audience}, not ${audience}.`,
        suggestions: [
          `Switch the audience to ${product.audience} or unlock "${product.name}".`,
        ],
      };
    }

    const variantCheck = hasUsableVariant(product, sel.selectedVariantId, undefined);
    if (!variantCheck.ok) {
      return {
        status: "CONFLICT",
        combinationKey: null,
        items: null,
        totalPricePaise: null,
        remainingBudgetPaise: null,
        score: null,
        explanations: [],
        totalFeasibleCount: 0,
        alternativeCount: 0,
        conflictSlot: slot,
        message: variantCheck.reason ?? `Locked "${product.name}" has no available stock.`,
        suggestions: [`Choose another in-stock size for "${product.name}" or unlock the ${slot.toLowerCase()} slot.`],
      };
    }

    lockedProducts[slot] = product;
    lockedVariantIds[slot] = variantCheck.variantId;
  }

  // Check if all three slots are locked
  if (lockedProducts.TOP && lockedProducts.BOTTOM && lockedProducts.THIRD) {
    const total =
      lockedProducts.TOP.pricePaise +
      lockedProducts.BOTTOM.pricePaise +
      lockedProducts.THIRD.pricePaise;
    if (total > budgetPaise) {
      return {
        status: "CONFLICT",
        combinationKey: null,
        items: null,
        totalPricePaise: total,
        remainingBudgetPaise: budgetPaise - total,
        score: null,
        explanations: [],
        totalFeasibleCount: 0,
        alternativeCount: 0,
        conflictSlot: "TOP",
        message: `All three locked items total ${formatINR(total)}, exceeding your ${formatINR(budgetPaise)} budget.`,
        suggestions: [
          `Raise your budget to at least ${formatINR(total)} or unlock at least one piece to remix.`,
        ],
      };
    }
    return {
      status: "ONLY_CURRENT_VALID",
      combinationKey: buildCombinationKey(
        lockedProducts.TOP.id,
        lockedProducts.BOTTOM.id,
        lockedProducts.THIRD.id,
      ),
      items: [
        { slot: "TOP", productId: lockedProducts.TOP.id, selectedVariantId: lockedVariantIds.TOP ?? null, isLocked: true },
        { slot: "BOTTOM", productId: lockedProducts.BOTTOM.id, selectedVariantId: lockedVariantIds.BOTTOM ?? null, isLocked: true },
        { slot: "THIRD", productId: lockedProducts.THIRD.id, selectedVariantId: lockedVariantIds.THIRD ?? null, isLocked: true },
      ],
      totalPricePaise: total,
      remainingBudgetPaise: budgetPaise - total,
      score: null,
      explanations: ["All three slots are locked — unlock at least one item to find alternatives."],
      totalFeasibleCount: 1,
      alternativeCount: 0,
      conflictSlot: null,
      message: "All slots are locked. Unlock at least one item to remix.",
      suggestions: ["Unlock any slot to explore other matching pieces."],
    };
  }

  // 2. Build candidate lists per slot (NO premature truncation!).
  const getCandidates = (slot: OutfitSlot, category: ProductCategory): Array<{
    product: OutfitEngineProduct;
    variantId: string | null;
  }> => {
    const locked = lockedProducts[slot];
    if (locked) {
      return [{ product: locked, variantId: lockedVariantIds[slot] ?? null }];
    }
    const preferredSize = preferredSizeBySlot?.[slot];
    return catalog
      .filter(
        (p) =>
          p.isActive &&
          p.category === category &&
          p.occasions.includes(occasion) &&
          (!audience || !p.audience || isAudienceCompatible(p.audience, audience)),
      )
      .map((p) => {
        const vc = hasUsableVariant(p, null, preferredSize);
        return vc.ok ? { product: p, variantId: vc.variantId } : null;
      })
      .filter((x): x is { product: OutfitEngineProduct; variantId: string | null } => x !== null);
  };

  const tops = getCandidates("TOP", "TOP");
  const bottoms = getCandidates("BOTTOM", "BOTTOM");
  const thirds = getCandidates("THIRD", thirdSlotType);

  // Check if any locked item already exceeds the budget by itself or with cheapest remaining candidates.
  const lockedSum =
    (lockedProducts.TOP?.pricePaise ?? 0) +
    (lockedProducts.BOTTOM?.pricePaise ?? 0) +
    (lockedProducts.THIRD?.pricePaise ?? 0);

  if (lockedSum > budgetPaise) {
    const firstLockedSlot = (["TOP", "BOTTOM", "THIRD"] as OutfitSlot[]).find(
      (s) => lockedProducts[s] !== undefined,
    )!;
    return {
      status: "CONFLICT",
      combinationKey: null,
      items: null,
      totalPricePaise: null,
      remainingBudgetPaise: null,
      score: null,
      explanations: [],
      totalFeasibleCount: 0,
      alternativeCount: 0,
      conflictSlot: firstLockedSlot,
      message: `Your locked items already total ${formatINR(lockedSum)}, which exceeds your ${formatINR(budgetPaise)} budget.`,
      suggestions: [
        `Increase your budget above ${formatINR(lockedSum)} or unlock one of your items.`,
      ],
    };
  }

  // 3. Enumerate ALL feasible combinations matching budget.
  interface RankedCombo {
    key: string;
    top: { product: OutfitEngineProduct; variantId: string | null };
    bottom: { product: OutfitEngineProduct; variantId: string | null };
    third: { product: OutfitEngineProduct; variantId: string | null };
    totalPricePaise: number;
    score: number;
    explanations: string[];
  }

  const feasible: RankedCombo[] = [];
  for (const t of tops) {
    for (const b of bottoms) {
      const tb = t.product.pricePaise + b.product.pricePaise;
      if (tb >= budgetPaise) continue;
      for (const th of thirds) {
        const total = tb + th.product.pricePaise;
        if (total > budgetPaise) continue;
        const { score, explanations } = scoreCombination(
          t.product,
          b.product,
          th.product,
          occasion,
          budgetPaise,
        );
        feasible.push({
          key: buildCombinationKey(t.product.id, b.product.id, th.product.id),
          top: t,
          bottom: b,
          third: th,
          totalPricePaise: total,
          score,
          explanations,
        });
      }
    }
  }

  if (feasible.length === 0) {
    // Compute minimum achievable budget with current locks to offer a concrete suggestion.
    const minTop = tops.length ? Math.min(...tops.map((x) => x.product.pricePaise)) : null;
    const minBot = bottoms.length ? Math.min(...bottoms.map((x) => x.product.pricePaise)) : null;
    const minThird = thirds.length ? Math.min(...thirds.map((x) => x.product.pricePaise)) : null;

    const suggestions: string[] = [];
    if (minTop != null && minBot != null && minThird != null) {
      const minPossible = minTop + minBot + minThird;
      suggestions.push(`Increase your budget to at least ${formatINR(minPossible)} to unlock a matching outfit.`);
    }
    if (Object.keys(lockedProducts).length > 0) {
      const lockedNames = Object.values(lockedProducts)
        .filter(Boolean)
        .map((p) => `"${p!.name}"`)
        .join(", ");
      suggestions.push(`Unlock ${lockedNames} to broaden the matching pieces.`);
    }
    suggestions.push(`Try switching the occasion from ${occasion.toLowerCase()} or toggling between Footwear and Accessory.`);

    return {
      status: "NO_MATCH",
      combinationKey: null,
      items: null,
      totalPricePaise: null,
      remainingBudgetPaise: null,
      score: null,
      explanations: [],
      totalFeasibleCount: 0,
      alternativeCount: 0,
      conflictSlot: null,
      message: `No complete ${occasion.toLowerCase()} outfit fits within ${formatINR(budgetPaise)} with your current constraints.`,
      suggestions,
    };
  }

  // Deterministic tie-breaking: higher score -> lower total price -> stable product-ID key.
  feasible.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.totalPricePaise !== b.totalPricePaise) return a.totalPricePaise - b.totalPricePaise;
    return a.key.localeCompare(b.key);
  });

  const curTop = currentBySlot.get("TOP")?.productId;
  const curBot = currentBySlot.get("BOTTOM")?.productId;
  const curThird = currentBySlot.get("THIRD")?.productId;
  const currentKey = curTop && curBot && curThird ? buildCombinationKey(curTop, curBot, curThird) : null;

  const excludedSet = new Set(excludedCombinationKeys);
  if (mode === "REMIX" && currentKey) {
    excludedSet.add(currentKey);
  }

  // Prefer unseen alternative first; if all alternatives were seen, cycle back excluding only current.
  let pool = feasible.filter((c) => !excludedSet.has(c.key));
  if (pool.length === 0 && mode === "REMIX") {
    const othersOnly = feasible.filter((c) => c.key !== currentKey);
    if (othersOnly.length > 0) {
      pool = othersOnly;
    } else {
      const only = feasible[0]!;
      return {
        status: "ONLY_CURRENT_VALID",
        combinationKey: only.key,
        items: [
          {
            slot: "TOP",
            productId: only.top.product.id,
            selectedVariantId: lockedProducts.TOP ? (lockedVariantIds.TOP ?? null) : (currentBySlot.get("TOP")?.selectedVariantId ?? only.top.variantId),
            isLocked: Boolean(lockedProducts.TOP),
          },
          {
            slot: "BOTTOM",
            productId: only.bottom.product.id,
            selectedVariantId: lockedProducts.BOTTOM ? (lockedVariantIds.BOTTOM ?? null) : (currentBySlot.get("BOTTOM")?.selectedVariantId ?? only.bottom.variantId),
            isLocked: Boolean(lockedProducts.BOTTOM),
          },
          {
            slot: "THIRD",
            productId: only.third.product.id,
            selectedVariantId: lockedProducts.THIRD ? (lockedVariantIds.THIRD ?? null) : (currentBySlot.get("THIRD")?.selectedVariantId ?? only.third.variantId),
            isLocked: Boolean(lockedProducts.THIRD),
          },
        ],
        totalPricePaise: only.totalPricePaise,
        remainingBudgetPaise: budgetPaise - only.totalPricePaise,
        score: only.score,
        explanations: only.explanations,
        totalFeasibleCount: 1,
        alternativeCount: 0,
        conflictSlot: null,
        message: "This is the only valid combination matching your current budget, occasion, and locks.",
        suggestions: ["Raise the budget or unlock an item to discover more alternatives."],
      };
    }
  }

  const chosen = pool[0] ?? feasible[0]!;
  const preserveVariant = (slot: OutfitSlot, candidateProductId: string, defaultVariantId: string | null) => {
    if (lockedProducts[slot]) return lockedVariantIds[slot] ?? null;
    const prev = currentBySlot.get(slot);
    if (prev && prev.productId === candidateProductId && prev.selectedVariantId) {
      return prev.selectedVariantId;
    }
    return defaultVariantId;
  };

  return {
    status: "MATCH",
    combinationKey: chosen.key,
    items: [
      {
        slot: "TOP",
        productId: chosen.top.product.id,
        selectedVariantId: preserveVariant("TOP", chosen.top.product.id, chosen.top.variantId),
        isLocked: Boolean(lockedProducts.TOP),
      },
      {
        slot: "BOTTOM",
        productId: chosen.bottom.product.id,
        selectedVariantId: preserveVariant("BOTTOM", chosen.bottom.product.id, chosen.bottom.variantId),
        isLocked: Boolean(lockedProducts.BOTTOM),
      },
      {
        slot: "THIRD",
        productId: chosen.third.product.id,
        selectedVariantId: preserveVariant("THIRD", chosen.third.product.id, chosen.third.variantId),
        isLocked: Boolean(lockedProducts.THIRD),
      },
    ],
    totalPricePaise: chosen.totalPricePaise,
    remainingBudgetPaise: budgetPaise - chosen.totalPricePaise,
    score: chosen.score,
    explanations: chosen.explanations,
    totalFeasibleCount: feasible.length,
    alternativeCount: Math.max(0, feasible.length - 1),
    conflictSlot: null,
    message:
      mode === "REMIX"
        ? `Remixed look found (${feasible.length} valid option${feasible.length === 1 ? "" : "s"} under ${formatINR(budgetPaise)}).`
        : `Found a curated look under ${formatINR(budgetPaise)}.`,
    suggestions: [],
  };
}
