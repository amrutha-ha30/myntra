import type {
  Audience,
  ColorFamily,
  Formality,
  GarmentCut,
  Occasion,
  OutfitSlot,
  Pattern,
  ProductCategory,
  ProductSummaryDTO,
  ThirdSlotType,
} from "@/types";
import { formatINR } from "@/lib/currency";
import { isAudienceCompatible } from "@/lib/constants";

export type FitVisionFitPreference = "SLIM" | "REGULAR" | "RELAXED" | "OVERSIZED";

export type BodyFrameType =
  | "BROAD_SHOULDERS"
  | "BALANCED"
  | "LOWER_EMPHASIS";

export type TorsoLegType =
  | "LONG_TORSO"
  | "BALANCED_PROPORTIONS"
  | "LONG_LEGS";

export interface BodyProfileEstimate {
  /** Relative pixel-aspect-corrected shoulder width divided by hip width */
  shoulderToHipRatio: number;
  /** Relative pixel-aspect-corrected shoulder-to-hip length divided by hip-to-ankle length */
  torsoToLegRatio: number;
  frameType: BodyFrameType;
  torsoType: TorsoLegType;
  /** Average visibility across key pose landmarks (0..1) */
  fullBodyScore: number;
  landmarksDetected: number;
  disclaimer: string;
}

export interface FitVisionRecommendInput {
  catalog: ProductSummaryDTO[];
  audience?: Audience;
  bodyProfile: BodyProfileEstimate | null;
  preferredFit: FitVisionFitPreference;
  occasion: Occasion;
  budgetPaise: number;
  preferredColors: ColorFamily[];
  thirdSlotType?: ThirdSlotType | "ANY";
  maxResults?: number;
}

export interface FitVisionRecommendedItem {
  slot: OutfitSlot;
  productId: string;
  slug: string;
  name: string;
  brand: string;
  category: ProductCategory;
  audience: Audience;
  pricePaise: number;
  image: string;
  imageAlt: string;
  primaryColor: string;
  colorFamily: ColorFamily;
  cut: GarmentCut;
  pattern: Pattern;
  formality: Formality;
  availableSizes: string[];
  inStockVariants: Array<{
    id: string;
    sizeLabel: string;
    stockQuantity: number;
  }>;
  /**
   * Only populated when explicitly matched to a user's fit profile or for
   * ONE_SIZE accessories. Never defaults to the smallest available size.
   */
  variantId: string | null;
}

export interface FitVisionOutfitRecommendation {
  rank: number;
  combinationKey: string;
  title: string;
  occasion: Occasion;
  thirdSlotType: ThirdSlotType;
  totalPricePaise: number;
  remainingBudgetPaise: number;
  score: number;
  items: FitVisionRecommendedItem[];
  explanations: string[];
}

export interface FitVisionRecommendResult {
  status: "OK" | "NO_MATCH";
  recommendations: FitVisionOutfitRecommendation[];
  totalFeasibleCount: number;
  message: string;
  suggestions: string[];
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

function isNeutralFamily(cf: ColorFamily): boolean {
  return cf === "NEUTRAL" || cf === "WHITE_CREAM" || cf === "BLACK_CHARCOAL";
}

function pairColorScore(a: ColorFamily, b: ColorFamily): number {
  if (a === b) return isNeutralFamily(a) ? 3 : 2;
  if (STRONG_PAIR_SET.has(`${a}:${b}`)) return 4;
  if (isNeutralFamily(a) || isNeutralFamily(b)) return 3;
  return 1;
}

function isBusyPattern(p: Pattern): boolean {
  return p === "PRINT" || p === "CHECK" || p === "STRIPE" || p === "EMBROIDERED";
}

export function classifyBodyProportions(
  shoulderToHipRatio: number,
  torsoToLegRatio: number,
  fullBodyScore: number,
  landmarksDetected = 33,
): BodyProfileEstimate {
  const safeS2H = Math.max(0.5, Math.min(2.2, Number(shoulderToHipRatio.toFixed(2))));
  const safeT2L = Math.max(0.4, Math.min(1.8, Number(torsoToLegRatio.toFixed(2))));

  const frameType: BodyFrameType =
    safeS2H >= 1.15
      ? "BROAD_SHOULDERS"
      : safeS2H <= 0.92
        ? "LOWER_EMPHASIS"
        : "BALANCED";

  const torsoType: TorsoLegType =
    safeT2L >= 0.88
      ? "LONG_TORSO"
      : safeT2L <= 0.72
        ? "LONG_LEGS"
        : "BALANCED_PROPORTIONS";

  return {
    shoulderToHipRatio: safeS2H,
    torsoToLegRatio: safeT2L,
    frameType,
    torsoType,
    fullBodyScore: Number(Math.max(0, Math.min(1, fullBodyScore)).toFixed(2)),
    landmarksDetected,
    disclaimer:
      "These relative ratios are visual estimates from a 2D photograph and pose landmarks. They are not exact body measurements, medically accurate values, or fit guarantees.",
  };
}

function getPreferredCutScore(cut: GarmentCut, pref: FitVisionFitPreference): number {
  switch (pref) {
    case "SLIM":
      if (cut === "SLIM" || cut === "TAILORED") return 4;
      if (cut === "REGULAR" || cut === "STANDARD") return 2;
      return 0;
    case "REGULAR":
      if (cut === "REGULAR" || cut === "STANDARD") return 4;
      if (cut === "TAILORED") return 3;
      return 1;
    case "RELAXED":
      if (cut === "RELAXED") return 4;
      if (cut === "REGULAR" || cut === "STANDARD") return 2;
      return 0;
    case "OVERSIZED":
      if (cut === "RELAXED") return 4;
      if (cut === "REGULAR" || cut === "STANDARD") return 1;
      return 0;
  }
}

function firstInStockVariant(product: ProductSummaryDTO) {
  return product.variants.find((v) => v.isActive && v.stockQuantity > 0) ?? null;
}

function makeTitle(top: ProductSummaryDTO, occasion: Occasion, rank: number): string {
  const occasionLabel =
    occasion === "OFFICE"
      ? "Office"
      : occasion === "ETHNIC"
        ? "Festive"
        : occasion === "PARTY"
          ? "Evening"
          : "Casual";
  const prefix = rank === 1 ? "Top Match" : rank === 2 ? "Balanced Alt" : "Style Twist";
  return `${prefix}: ${top.primaryColor} ${occasionLabel} Look`;
}

export function generateFitVisionRecommendations(
  input: FitVisionRecommendInput,
): FitVisionRecommendResult {
  const maxResults = input.maxResults ?? 3;
  const thirdPref = input.thirdSlotType ?? "ANY";

  const inStockActive = input.catalog.filter(
    (p) =>
      p.isActive &&
      firstInStockVariant(p) !== null &&
      isAudienceCompatible(p.audience, input.audience),
  );

  const occasionPool = inStockActive.filter((p) => p.occasions.includes(input.occasion));
  const tops = occasionPool.filter((p) => p.category === "TOP");
  const bottoms = occasionPool.filter((p) => p.category === "BOTTOM");
  const thirds = occasionPool.filter((p) =>
    thirdPref === "ANY"
      ? p.category === "FOOTWEAR" || p.category === "ACCESSORY"
      : p.category === thirdPref,
  );

  if (tops.length === 0 || bottoms.length === 0 || thirds.length === 0) {
    return {
      status: "NO_MATCH",
      recommendations: [],
      totalFeasibleCount: 0,
      message:
        "Not enough in-stock items match this occasion and slot preference in the catalog.",
      suggestions: [
        "Switch the third slot to Any (Footwear or Accessory).",
        "Try another occasion such as Casual or Office.",
      ],
    };
  }

  const preferredColorSet = new Set(input.preferredColors);

  interface Candidate {
    top: ProductSummaryDTO;
    bottom: ProductSummaryDTO;
    third: ProductSummaryDTO;
    totalPricePaise: number;
    score: number;
    explanations: string[];
  }

  const candidates: Candidate[] = [];

  for (const top of tops) {
    for (const bottom of bottoms) {
      if (top.pricePaise + bottom.pricePaise > input.budgetPaise) continue;

      for (const third of thirds) {
        const total = top.pricePaise + bottom.pricePaise + third.pricePaise;
        if (total > input.budgetPaise) continue;

        let score = 0;
        const explanations: string[] = [];

        // 1. Color harmony
        const tbColor = pairColorScore(top.colorFamily, bottom.colorFamily);
        const thirdHarmony = Math.max(
          pairColorScore(top.colorFamily, third.colorFamily),
          pairColorScore(bottom.colorFamily, third.colorFamily),
        );
        score += tbColor * 4 + thirdHarmony * 2;
        if (tbColor >= 4) {
          explanations.push(
            `${top.primaryColor} top pairs cleanly with the ${bottom.primaryColor} bottom.`,
          );
        }

        // 2. Pattern balance
        if (isBusyPattern(top.pattern) && isBusyPattern(bottom.pattern)) {
          score -= 6;
        } else if (isBusyPattern(top.pattern) && bottom.pattern === "SOLID") {
          score += 5;
          explanations.push("Solid bottoms keep the patterned top visually balanced.");
        } else if (top.pattern === "SOLID" && bottom.pattern === "SOLID") {
          score += 3;
        }

        // 3. Preferred colors
        const matchedColors = [top, bottom, third].filter((p) =>
          preferredColorSet.has(p.colorFamily),
        );
        if (matchedColors.length > 0) {
          score += matchedColors.length * 6;
          explanations.push(
            `Matches your preferred colour palette (${Array.from(
              new Set(matchedColors.map((m) => m.primaryColor)),
            ).join(", ")}).`,
          );
        }

        // 4. Preferred fit matching
        const topFitScore = getPreferredCutScore(top.cut, input.preferredFit);
        const bottomFitScore = getPreferredCutScore(bottom.cut, input.preferredFit);
        score += (topFitScore + bottomFitScore) * 2;
        if (topFitScore >= 4 || bottomFitScore >= 4) {
          const fitLabel = input.preferredFit.toLowerCase();
          explanations.push(`Aligns with your ${fitLabel} fit preference.`);
        }

        // 5. Body proportion guidance (only when body profile is provided)
        if (input.bodyProfile) {
          const { frameType, torsoType } = input.bodyProfile;
          if (frameType === "BROAD_SHOULDERS") {
            if (bottom.cut === "RELAXED" || bottom.cut === "REGULAR") {
              score += 5;
              explanations.push(
                "Adds visual balance below broader-estimated shoulders with a regular/relaxed bottom.",
              );
            }
            if (top.pattern === "SOLID") {
              score += 2;
            }
          } else if (frameType === "LOWER_EMPHASIS") {
            if (isBusyPattern(top.pattern) || !isNeutralFamily(top.colorFamily)) {
              score += 4;
              explanations.push(
                "Draws attention upward to balance your estimated shoulder-to-hip proportion.",
              );
            }
            if (bottom.pattern === "SOLID") {
              score += 2;
            }
          } else {
            score += 3;
            explanations.push(
              "Clean, proportional silhouette suited to your balanced frame estimate.",
            );
          }

          if (torsoType === "LONG_TORSO" && top.colorFamily !== bottom.colorFamily) {
            score += 3;
            explanations.push(
              "Clear top-to-bottom colour separation helps elongate your leg line visually.",
            );
          } else if (torsoType === "LONG_LEGS" && (top.cut === "RELAXED" || isBusyPattern(top.pattern))) {
            score += 3;
            explanations.push(
              "A slightly richer or relaxed top balances your longer-leg proportion estimate.",
            );
          }
        }

        // 6. Budget efficiency (reward staying comfortably inside budget)
        const remaining = input.budgetPaise - total;
        const utilization = total / Math.max(1, input.budgetPaise);
        if (utilization >= 0.65 && utilization <= 1.0) {
          score += 3;
        }
        explanations.push(
          `In-stock ${input.occasion.toLowerCase()} outfit leaving ${formatINR(remaining)} under your budget.`,
        );

        candidates.push({
          top,
          bottom,
          third,
          totalPricePaise: total,
          score,
          explanations: explanations.slice(0, 4),
        });
      }
    }
  }

  if (candidates.length === 0) {
    const cheapestTop = Math.min(...tops.map((p) => p.pricePaise));
    const cheapestBottom = Math.min(...bottoms.map((p) => p.pricePaise));
    const cheapestThird = Math.min(...thirds.map((p) => p.pricePaise));
    const minPossible = cheapestTop + cheapestBottom + cheapestThird;

    return {
      status: "NO_MATCH",
      recommendations: [],
      totalFeasibleCount: 0,
      message: `No complete in-stock ${input.occasion.toLowerCase()} outfit fits within ${formatINR(input.budgetPaise)}.`,
      suggestions: [
        `Increase your budget to at least ${formatINR(minPossible)} to cover the lowest-priced valid combination.`,
        "Try switching the occasion or third slot to Any.",
      ],
    };
  }

  // Deterministic ranking: highest score, then slightly tighter budget utilization, then IDs
  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.totalPricePaise !== b.totalPricePaise) return a.totalPricePaise - b.totalPricePaise;
    return a.top.id.localeCompare(b.top.id);
  });

  // Select up to `maxResults` diverse outfits (avoid repeating the exact same top+bottom pair or top when possible)
  const picked: Candidate[] = [];
  const usedTopBottom = new Set<string>();
  const usedTops = new Set<string>();
  const usedBottoms = new Set<string>();

  for (const c of candidates) {
    if (picked.length >= maxResults) break;
    const tbKey = `${c.top.id}|${c.bottom.id}`;
    if (usedTopBottom.has(tbKey) || usedTops.has(c.top.id) || usedBottoms.has(c.bottom.id)) {
      continue;
    }
    picked.push(c);
    usedTopBottom.add(tbKey);
    usedTops.add(c.top.id);
    usedBottoms.add(c.bottom.id);
  }

  // Relax diversity constraint if catalog subset is small
  if (picked.length < maxResults) {
    for (const c of candidates) {
      if (picked.length >= maxResults) break;
      const tbKey = `${c.top.id}|${c.bottom.id}`;
      if (usedTopBottom.has(tbKey)) continue;
      picked.push(c);
      usedTopBottom.add(tbKey);
    }
  }

  if (picked.length < maxResults) {
    for (const c of candidates) {
      if (picked.length >= maxResults) break;
      const already = picked.some(
        (p) =>
          p.top.id === c.top.id &&
          p.bottom.id === c.bottom.id &&
          p.third.id === c.third.id,
      );
      if (!already) picked.push(c);
    }
  }

  const recommendations: FitVisionOutfitRecommendation[] = picked.map((c, idx) => {
    const rank = idx + 1;
    const thirdSlotType: ThirdSlotType =
      c.third.category === "ACCESSORY" ? "ACCESSORY" : "FOOTWEAR";

    const items: FitVisionRecommendedItem[] = (
      [
        { slot: "TOP", prod: c.top },
        { slot: "BOTTOM", prod: c.bottom },
        { slot: "THIRD", prod: c.third },
      ] as Array<{ slot: OutfitSlot; prod: ProductSummaryDTO }>
    ).map(({ slot, prod }) => {
      const inStockVariants = prod.variants
        .filter((v) => v.isActive && v.stockQuantity > 0)
        .map((v) => ({
          id: v.id,
          sizeLabel: v.sizeLabel,
          stockQuantity: v.stockQuantity,
        }));
      const oneSizeOnly =
        prod.category === "ACCESSORY"
          ? (inStockVariants.find((v) => v.sizeLabel === "ONE_SIZE") ?? null)
          : null;
      return {
        slot,
        productId: prod.id,
        slug: prod.slug,
        name: prod.name,
        brand: prod.brand,
        category: prod.category,
        audience: prod.audience,
        pricePaise: prod.pricePaise,
        image: prod.images[0] ?? "/products/placeholder.svg",
        imageAlt: prod.imageAlt,
        primaryColor: prod.primaryColor,
        colorFamily: prod.colorFamily,
        cut: prod.cut,
        pattern: prod.pattern,
        formality: prod.formality,
        availableSizes: prod.availableSizes,
        inStockVariants,
        // Never blindly auto-select the smallest available apparel/footwear size.
        variantId: oneSizeOnly?.id ?? null,
      };
    });

    return {
      rank,
      combinationKey: `${c.top.id}|${c.bottom.id}|${c.third.id}`,
      title: makeTitle(c.top, input.occasion, rank),
      occasion: input.occasion,
      thirdSlotType,
      totalPricePaise: c.totalPricePaise,
      remainingBudgetPaise: input.budgetPaise - c.totalPricePaise,
      score: c.score,
      items,
      explanations: c.explanations,
    };
  });

  return {
    status: "OK",
    recommendations,
    totalFeasibleCount: candidates.length,
    message: `Found ${candidates.length} valid in-stock ${input.occasion.toLowerCase()} combinations within ${formatINR(input.budgetPaise)}. Showing top ${recommendations.length}.`,
    suggestions: [],
  };
}
