import type { OutfitSlot } from "@/types";
import { isAudienceCompatible } from "@/lib/constants";
import {
  recommendFit,
  type FitAdvisorInput,
  type FitProductInput,
  type FitRecommendationResult,
} from "@/server/domain/fit-engine";

export interface OutfitConfidenceItemInput {
  slot: OutfitSlot;
  product: FitProductInput;
  selectedVariantId?: string | null;
}

export interface OutfitItemConfidenceDTO {
  slot: OutfitSlot;
  productId: string;
  productName: string;
  category: FitProductInput["category"];
  recommendation: FitRecommendationResult;
  suggestedAlternatives: Array<{
    productId: string;
    name: string;
    brand: string;
    recommendedSize: string;
    confidencePercent: number;
  }>;
}

export interface WholeOutfitConfidenceDTO {
  overallConfidencePercent: number | null;
  status: "MEASURED" | "ESTIMATED" | "LOW_DATA" | "OUT_OF_STOCK";
  headline: string;
  explanation: string;
  measurementBasedCount: number;
  roughEstimateCount: number;
  insufficientDataCount: number;
  outOfStockCount: number;
  weakestSlot: OutfitSlot | null;
  weakestProductId: string | null;
  weakestReason: string | null;
  items: OutfitItemConfidenceDTO[];
}

function itemHealthRank(rec: FitRecommendationResult): number {
  if (rec.isOutOfStock) return 0;
  if (rec.isOutsideChartRange) return 1;
  if (rec.method === "INSUFFICIENT_DATA") return 2;
  if (rec.method === "ONE_SIZE_STANDARD") return 100; // Neutral — never weakest unless out of stock
  return rec.confidencePercent ?? 3;
}

/**
 * Evaluates every item in an outfit individually using the real deterministic
 * Fit Engine. Never fabricates missing measurements or confidence scores.
 */
export function evaluateWholeOutfitConfidence(
  items: readonly OutfitConfidenceItemInput[],
  profile: FitAdvisorInput | null,
  alternativeCatalog: readonly FitProductInput[] = [],
): WholeOutfitConfidenceDTO {
  const safeProfile: FitAdvisorInput = profile ?? {
    preferredFit: "REGULAR",
  };

  let measurementBasedCount = 0;
  let roughEstimateCount = 0;
  let insufficientDataCount = 0;
  let outOfStockCount = 0;
  const numericScores: number[] = [];

  const evaluatedItems: OutfitItemConfidenceDTO[] = items.map((entry) => {
    const rec = recommendFit(entry.product, safeProfile);

    if (rec.isOutOfStock) outOfStockCount += 1;
    if (rec.method === "MEASUREMENT_BASED" || rec.method === "FOOTWEAR_SUPPLIED") {
      measurementBasedCount += 1;
    } else if (rec.method === "HEIGHT_WEIGHT_ONLY") {
      roughEstimateCount += 1;
    } else if (rec.method === "INSUFFICIENT_DATA" || rec.method === "OUT_OF_RANGE") {
      insufficientDataCount += 1;
    }

    if (rec.confidencePercent !== null && rec.method !== "ONE_SIZE_STANDARD") {
      numericScores.push(rec.confidencePercent);
    }

    // Suggest up to 2 better-fitting in-stock alternatives in the same category when weak or out of stock
    const needsAlt =
      rec.isOutOfStock ||
      rec.isOutsideChartRange ||
      (rec.confidencePercent !== null && rec.confidencePercent < 60);

    const suggestedAlternatives: OutfitItemConfidenceDTO["suggestedAlternatives"] = [];
    if (needsAlt && alternativeCatalog.length > 0 && entry.product.category !== "ACCESSORY") {
      const currentScore = rec.isOutOfStock ? -1 : (rec.confidencePercent ?? 0);
      const candidates = alternativeCatalog
        .filter(
          (cand) =>
            cand.id !== entry.product.id &&
            cand.category === entry.product.category &&
            (!entry.product.audience ||
              !cand.audience ||
              isAudienceCompatible(cand.audience, entry.product.audience)),
        )
        .map((cand) => {
          const altRec = recommendFit(cand, safeProfile);
          return { cand, altRec };
        })
        .filter(
          ({ altRec }) =>
            altRec.recommendedSize !== null &&
            !altRec.isOutOfStock &&
            !altRec.isOutsideChartRange &&
            altRec.confidencePercent !== null &&
            altRec.confidencePercent > currentScore,
        )
        .sort((a, b) => (b.altRec.confidencePercent ?? 0) - (a.altRec.confidencePercent ?? 0))
        .slice(0, 2);

      for (const { cand, altRec } of candidates) {
        suggestedAlternatives.push({
          productId: cand.id,
          name: cand.name,
          brand: cand.brand,
          recommendedSize: altRec.recommendedSize!,
          confidencePercent: altRec.confidencePercent!,
        });
      }
    }

    return {
      slot: entry.slot,
      productId: entry.product.id,
      productName: entry.product.name,
      category: entry.product.category,
      recommendation: rec,
      suggestedAlternatives,
    };
  });

  // Identify weakest non-accessory (or out-of-stock accessory) item
  const candidatesForWeakest = evaluatedItems.filter(
    (item) =>
      item.recommendation.method !== "ONE_SIZE_STANDARD" ||
      item.recommendation.isOutOfStock,
  );
  candidatesForWeakest.sort(
    (a, b) => itemHealthRank(a.recommendation) - itemHealthRank(b.recommendation),
  );
  const weakest = candidatesForWeakest[0] ?? null;

  let overallConfidencePercent: number | null = null;
  if (numericScores.length > 0) {
    const mean = numericScores.reduce((sum, n) => sum + n, 0) / numericScores.length;
    // Honest penalty if some items are out of stock or lack data
    const penalized = mean - outOfStockCount * 10 - insufficientDataCount * 8;
    overallConfidencePercent = Math.max(10, Math.min(85, Math.round(penalized)));
  }

  let status: WholeOutfitConfidenceDTO["status"];
  let headline: string;
  let explanation: string;

  if (outOfStockCount > 0) {
    status = "OUT_OF_STOCK";
    headline = `${outOfStockCount} item${outOfStockCount === 1 ? "" : "s"} out of stock in your size`;
    explanation =
      "Overall outfit fit confidence is reduced because at least one recommended size is out of stock. Check suggested alternatives.";
  } else if (overallConfidencePercent === null) {
    status = "LOW_DATA";
    headline = "Add your measurements to evaluate outfit fit";
    explanation =
      "Not enough profile data (height, weight, chest/waist/hip, or UK shoe size) to compute honest outfit fit confidence.";
  } else if (roughEstimateCount > 0 || insufficientDataCount > 0) {
    status = "ESTIMATED";
    headline = `Estimated outfit confidence: ${overallConfidencePercent}%`;
    explanation = `Based on ${measurementBasedCount} measurement-based, ${roughEstimateCount} rough height/weight estimate${roughEstimateCount === 1 ? "" : "s"}, and ${insufficientDataCount} item${insufficientDataCount === 1 ? "" : "s"} missing data. Prototype score, not a guarantee.`;
  } else {
    status = "MEASURED";
    headline = `Measurement-based outfit confidence: ${overallConfidencePercent}%`;
    explanation =
      "All evaluated items were matched against your saved measurements and product size charts. Prototype score, not a guarantee.";
  }

  const weakestReason = weakest
    ? weakest.recommendation.isOutOfStock
      ? `Recommended size ${weakest.recommendation.recommendedSize ?? ""} is out of stock.`
      : weakest.recommendation.isOutsideChartRange
        ? "Outside this product's supported size chart range."
        : weakest.recommendation.method === "INSUFFICIENT_DATA"
          ? `Missing: ${weakest.recommendation.missingInformation.join(", ") || "measurements"}.`
          : weakest.recommendation.isRoughEstimate
            ? `Rough height/weight estimate (${weakest.recommendation.confidencePercent ?? "—"}%).`
            : `Lowest fit confidence in outfit (${weakest.recommendation.confidencePercent ?? "—"}%).`
    : null;

  return {
    overallConfidencePercent,
    status,
    headline,
    explanation,
    measurementBasedCount,
    roughEstimateCount,
    insufficientDataCount,
    outOfStockCount,
    weakestSlot: weakest?.slot ?? null,
    weakestProductId: weakest?.productId ?? null,
    weakestReason,
    items: evaluatedItems,
  };
}
