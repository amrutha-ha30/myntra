import type {
  Audience,
  GarmentCut,
  PreferredFit,
  ProductCategory,
  SizeChartDTO,
  SizeChartRowDTO,
  StretchLevel,
} from "@/types";
import { FIT_CONFIDENCE_CAPS } from "@/lib/constants";

/**
 * Pure, deterministic prototype Fit Engine.
 * All ease offsets, weights, and reference profile tolerances below are
 * DEMONSTRATION ASSUMPTIONS documented in docs/decisions.md.
 * Confidence scores are heuristic evidence scores — NOT calibrated probabilities.
 */

export type FitMethod =
  | "MEASUREMENT_BASED"
  | "HEIGHT_WEIGHT_ONLY"
  | "FOOTWEAR_SUPPLIED"
  | "ONE_SIZE_STANDARD"
  | "INSUFFICIENT_DATA"
  | "OUT_OF_RANGE";

export interface FitAdvisorInput {
  heightCm?: number | null;
  weightKg?: number | null;
  preferredFit: PreferredFit;
  audience?: Audience;
  chestCm?: number | null;
  waistCm?: number | null;
  hipCm?: number | null;
  usualShoeSize?: number | null;
}

export interface FitProductInput {
  id: string;
  name: string;
  brand: string;
  category: ProductCategory;
  audience?: Audience;
  cut: GarmentCut;
  stretchLevel: StretchLevel;
  sizeChart: SizeChartDTO | null;
  variants: Array<{
    id: string;
    sizeLabel: string;
    stockQuantity: number;
    isActive: boolean;
  }>;
}

export interface FitScoreBreakdown {
  sizeLabel: string;
  distance: number;
  inStock: boolean;
}

export interface FitRecommendationResult {
  productId: string;
  recommendedSize: string | null;
  recommendedVariantId: string | null;
  adjacentAlternative: string | null;
  confidencePercent: number | null;
  method: FitMethod;
  isRoughEstimate: boolean;
  isOutOfStock: boolean;
  isOutsideChartRange: boolean;
  headline: string;
  explanation: string;
  confidenceNote: string;
  disclaimer: string;
  missingInformation: string[];
  details: string[];
  candidates: FitScoreBreakdown[];
}

// Demonstration ease assumptions (in cm) added to body measurement to reach target garment measurement.
export const TOP_CHEST_EASE_CM: Record<PreferredFit, number> = {
  SLIM: 5,
  REGULAR: 8,
  RELAXED: 12,
};

export const TOP_CUT_EASE_OFFSET_CM: Record<GarmentCut, number> = {
  SLIM: -1,
  TAILORED: 0,
  REGULAR: 0,
  RELAXED: 2,
  STANDARD: 0,
};

export const BOTTOM_WAIST_EASE_CM: Record<PreferredFit, number> = {
  SLIM: 1,
  REGULAR: 2.5,
  RELAXED: 4.5,
};

export const BOTTOM_HIP_EASE_CM: Record<PreferredFit, number> = {
  SLIM: 4,
  REGULAR: 7,
  RELAXED: 10,
};

export const BOTTOM_CUT_EASE_OFFSET_CM: Record<GarmentCut, number> = {
  SLIM: -0.5,
  TAILORED: 0,
  REGULAR: 0,
  RELAXED: 1.5,
  STANDARD: 0,
};

// Under-sizing penalty multiplier when garment has less room than target ease.
export const TIGHTNESS_PENALTY_BY_STRETCH: Record<StretchLevel, number> = {
  NONE: 1.85,
  LOW: 1.5,
  MEDIUM: 1.25,
  HIGH: 1.05,
};

// Height/weight-only demo rule: preferred fit shifts effective reference weight slightly.
const HW_PREFERRED_FIT_WEIGHT_SHIFT_KG: Record<PreferredFit, number> = {
  SLIM: -2.5,
  REGULAR: 0,
  RELAXED: 3.5,
};

const PROTOTYPE_DISCLAIMER = "Prototype confidence score; not a measured probability of fit.";
const ESTIMATED_SUMMARY = "Estimated from your profile and this product's size chart.";

function roundInt(n: number): number {
  return Math.round(n);
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function findVariant(product: FitProductInput, sizeLabel: string | null) {
  if (!sizeLabel) return null;
  return product.variants.find((v) => v.sizeLabel === sizeLabel) ?? null;
}

function isVariantInStock(product: FitProductInput, sizeLabel: string): boolean {
  const v = findVariant(product, sizeLabel);
  return Boolean(v && v.isActive && v.stockQuantity > 0);
}

function getOrderedRows(chart: SizeChartDTO): SizeChartRowDTO[] {
  return [...chart.rows].sort((a, b) => a.sortOrder - b.sortOrder);
}

function computeNormalizedGap(best: number, secondBest: number | undefined): number {
  if (secondBest === undefined) return 1;
  const diff = Math.max(0, secondBest - best);
  return clamp(diff / 0.8, 0, 1);
}

export function recommendFit(
  product: FitProductInput,
  input: FitAdvisorInput,
): FitRecommendationResult {
  // 1. One-size accessories: never fabricate fit confidence percentages.
  if (product.category === "ACCESSORY" || product.sizeChart?.sizeSystem === "ONE_SIZE") {
    const oneSizeVariant =
      product.variants.find((v) => v.sizeLabel === "ONE_SIZE") ?? product.variants[0] ?? null;
    const inStock = Boolean(oneSizeVariant && oneSizeVariant.isActive && oneSizeVariant.stockQuantity > 0);
    return {
      productId: product.id,
      recommendedSize: oneSizeVariant?.sizeLabel ?? "ONE_SIZE",
      recommendedVariantId: oneSizeVariant?.id ?? null,
      adjacentAlternative: null,
      confidencePercent: null,
      method: "ONE_SIZE_STANDARD",
      isRoughEstimate: false,
      isOutOfStock: !inStock,
      isOutsideChartRange: false,
      headline: inStock ? "One Size Fits Most" : "One Size (Currently Out of Stock)",
      explanation: "This accessory uses a standard one-size format; body measurements are not required.",
      confidenceNote: "No confidence percentage applies to one-size accessories.",
      disclaimer: PROTOTYPE_DISCLAIMER,
      missingInformation: [],
      details: ["Standard accessory sizing — review dimensions in the product description."],
      candidates: [],
    };
  }

  // 2. Footwear: require explicit usual shoe size (UK). Never infer from height/weight.
  if (product.category === "FOOTWEAR") {
    if (input.usualShoeSize == null) {
      return {
        productId: product.id,
        recommendedSize: null,
        recommendedVariantId: null,
        adjacentAlternative: null,
        confidencePercent: null,
        method: "INSUFFICIENT_DATA",
        isRoughEstimate: false,
        isOutOfStock: false,
        isOutsideChartRange: false,
        headline: "Enter your usual UK shoe size",
        explanation:
          "Footwear size cannot be inferred from height or weight. Provide your usual UK shoe size to check this pair.",
        confidenceNote: "No estimate available without a usual UK shoe size.",
        disclaimer: PROTOTYPE_DISCLAIMER,
        missingInformation: ["Usual shoe size (UK)"],
        details: ["All FitTogether footwear uses the UK sizing system."],
        candidates: [],
      };
    }

    const chart = product.sizeChart;
    const rows = chart ? getOrderedRows(chart).filter((r) => r.shoeSizeUk != null) : [];
    const targetUk = input.usualShoeSize + (input.preferredFit === "RELAXED" ? 0.25 : 0);

    if (rows.length === 0) {
      const exactLabel = String(Math.round(input.usualShoeSize));
      const matched = findVariant(product, exactLabel);
      const inStock = Boolean(matched && matched.isActive && matched.stockQuantity > 0);
      return {
        productId: product.id,
        recommendedSize: matched ? exactLabel : null,
        recommendedVariantId: matched?.id ?? null,
        adjacentAlternative: null,
        confidencePercent: matched ? 70 : null,
        method: matched ? "FOOTWEAR_SUPPLIED" : "OUT_OF_RANGE",
        isRoughEstimate: false,
        isOutOfStock: matched ? !inStock : false,
        isOutsideChartRange: !matched,
        headline: matched
          ? `Recommended: UK ${exactLabel}`
          : `UK ${exactLabel} is outside this product's range`,
        explanation: matched
          ? `Matched directly to your supplied UK ${input.usualShoeSize} shoe size.`
          : `This pair does not offer UK ${exactLabel}. Please choose manually from the available sizes.`,
        confidenceNote: ESTIMATED_SUMMARY,
        disclaimer: PROTOTYPE_DISCLAIMER,
        missingInformation: [],
        details: ["Based on your supplied UK shoe size."],
        candidates: [],
      };
    }

    const minUk = Math.min(...rows.map((r) => r.shoeSizeUk!));
    const maxUk = Math.max(...rows.map((r) => r.shoeSizeUk!));
    const isKidsFootwear = product.audience === "KIDS" || rows.some((r) => /^K\d+/i.test(r.sizeLabel));
    const formatUkLabel = (label: string) =>
      /^K\d+/i.test(label) ? `UK ${label}` : `UK ${label}`;

    if (input.usualShoeSize < minUk - 0.5 || input.usualShoeSize > maxUk + 0.5) {
      return {
        productId: product.id,
        recommendedSize: null,
        recommendedVariantId: null,
        adjacentAlternative: null,
        confidencePercent: null,
        method: "OUT_OF_RANGE",
        isRoughEstimate: false,
        isOutOfStock: false,
        isOutsideChartRange: true,
        headline: isKidsFootwear ? "Outside supported kids UK size range" : "Outside supported UK size range",
        explanation: `Your UK ${input.usualShoeSize} shoe size falls outside this demo chart (${isKidsFootwear ? "Kids UK" : "UK"} ${minUk}–${maxUk}).`,
        confidenceNote: "No forced endpoint size is recommended outside the chart.",
        disclaimer: PROTOTYPE_DISCLAIMER,
        missingInformation: [],
        details: [`Supported range: ${isKidsFootwear ? "Kids UK" : "UK"} ${minUk} to ${maxUk}.`],
        candidates: [],
      };
    }

    const scored = rows
      .map((row) => ({
        row,
        distance: Math.abs(row.shoeSizeUk! - targetUk),
        inStock: isVariantInStock(product, row.sizeLabel),
      }))
      .sort((a, b) => a.distance - b.distance || a.row.sortOrder - b.row.sortOrder);

    const best = scored[0]!;
    const second = scored[1];
    const isBetween = second !== undefined && Math.abs(second.distance - best.distance) <= 0.35;
    const confidence = clamp(
      roundInt(
        82 - best.distance * 18 + (input.preferredFit === "REGULAR" ? 2 : 0) - (isBetween ? 10 : 0),
      ),
      40,
      FIT_CONFIDENCE_CAPS.FOOTWEAR_SUPPLIED,
    );
    const variant = findVariant(product, best.row.sizeLabel);

    return {
      productId: product.id,
      recommendedSize: best.row.sizeLabel,
      recommendedVariantId: variant?.id ?? null,
      adjacentAlternative: isBetween && second ? second.row.sizeLabel : null,
      confidencePercent: confidence,
      method: "FOOTWEAR_SUPPLIED",
      isRoughEstimate: false,
      isOutOfStock: !best.inStock,
      isOutsideChartRange: false,
      headline: `Recommended: ${formatUkLabel(best.row.sizeLabel)}${!best.inStock ? " (Out of stock)" : ""}`,
      explanation: isBetween && second
        ? `Your UK ${input.usualShoeSize} sits close to ${formatUkLabel(best.row.sizeLabel)} and ${formatUkLabel(second.row.sizeLabel)} on ${chart!.name}.`
        : `Matches your supplied UK ${input.usualShoeSize} (${input.preferredFit.toLowerCase()} comfort preference) on ${chart!.name}.`,
      confidenceNote: ESTIMATED_SUMMARY,
      disclaimer: PROTOTYPE_DISCLAIMER,
      missingInformation: [],
      details: [
        `Footwear system: ${isKidsFootwear ? "Kids UK" : "UK"} sizes (${chart!.name}).`,
        best.row.footLengthCm ? `Reference foot length for ${formatUkLabel(best.row.sizeLabel)}: ~${best.row.footLengthCm} cm.` : "Demo reference footwear sizing.",
        ...(!best.inStock
          ? [`${formatUkLabel(best.row.sizeLabel)} is currently out of stock. The recommendation stays unchanged; consider another size or style.`]
          : []),
      ],
      candidates: scored.map((s) => ({
        sizeLabel: s.row.sizeLabel,
        distance: Number(s.distance.toFixed(2)),
        inStock: s.inStock,
      })),
    };
  }

  // 3. Apparel (TOP or BOTTOM): require a size chart
  const chart = product.sizeChart;
  if (!chart || chart.rows.length === 0) {
    return {
      productId: product.id,
      recommendedSize: null,
      recommendedVariantId: null,
      adjacentAlternative: null,
      confidencePercent: null,
      method: "INSUFFICIENT_DATA",
      isRoughEstimate: false,
      isOutOfStock: false,
      isOutsideChartRange: false,
      headline: "No size chart available",
      explanation: "This product does not yet have a size chart configured. Please select a size manually.",
      confidenceNote: "Fit estimate requires product size chart measurements.",
      disclaimer: PROTOTYPE_DISCLAIMER,
      missingInformation: ["Product size chart"],
      details: [],
      candidates: [],
    };
  }

  const rows = getOrderedRows(chart);
  const missingInfo: string[] = [];

  // 3A. Measurement-based method for TOP
  if (product.category === "TOP" && input.chestCm != null) {
    const ease = TOP_CHEST_EASE_CM[input.preferredFit] + TOP_CUT_EASE_OFFSET_CM[product.cut];
    const targetGarmentChest = input.chestCm + ease;
    const tightnessPenalty = TIGHTNESS_PENALTY_BY_STRETCH[product.stretchLevel];
    const validRows = rows.filter((r) => r.garmentChestCm != null);

    if (validRows.length > 0) {
      const minChest = Math.min(...validRows.map((r) => r.garmentChestCm!));
      const maxChest = Math.max(...validRows.map((r) => r.garmentChestCm!));

      // Out-of-range check: avoid forcing endpoint S or XL when clearly outside chart
      if (targetGarmentChest < minChest - 6 || targetGarmentChest > maxChest + 6) {
        return {
          productId: product.id,
          recommendedSize: null,
          recommendedVariantId: null,
          adjacentAlternative: null,
          confidencePercent: null,
          method: "OUT_OF_RANGE",
          isRoughEstimate: false,
          isOutOfStock: false,
          isOutsideChartRange: true,
          headline: "Outside this demo size chart",
          explanation: `Your chest (${input.chestCm} cm) with ${input.preferredFit.toLowerCase()} ease targets a ~${Math.round(targetGarmentChest)} cm garment chest, outside ${chart.name} (${minChest}–${maxChest} cm).`,
          confidenceNote: "We do not force S or XL when inputs fall outside the supported chart.",
          disclaimer: PROTOTYPE_DISCLAIMER,
          missingInformation: [],
          details: [`Chart garment chest range: ${minChest} cm to ${maxChest} cm.`],
          candidates: [],
        };
      }

      const scored = validRows
        .map((row) => {
          const diff = row.garmentChestCm! - targetGarmentChest; // negative = tighter than target
          const weightedDiff = diff < 0 ? Math.abs(diff) * tightnessPenalty : Math.abs(diff);
          const normalized = weightedDiff / 6; // 6cm ≈ one apparel size step
          return {
            row,
            diff,
            distance: normalized,
            inStock: isVariantInStock(product, row.sizeLabel),
          };
        })
        .sort((a, b) => a.distance - b.distance || a.row.sortOrder - b.row.sortOrder);

      const best = scored[0]!;
      const second = scored[1];
      const isBetween = second !== undefined && second.distance - best.distance <= 0.28;
      const gapScore = computeNormalizedGap(best.distance, second?.distance);
      const fitQuality = clamp(1 - best.distance * 0.45, 0.2, 1);
      const completeness = input.heightCm != null && input.weightKg != null ? 1 : 0.85;
      const rawScore = 40 + fitQuality * 28 + gapScore * 12 + completeness * 8 - (isBetween ? 10 : 0);
      const confidence = clamp(roundInt(rawScore), 42, FIT_CONFIDENCE_CAPS.MEASUREMENT_BASED);
      const variant = findVariant(product, best.row.sizeLabel);

      if (input.heightCm == null) missingInfo.push("Height (cm) for length context");
      if (input.weightKg == null) missingInfo.push("Weight (kg) for cross-check");

      return {
        productId: product.id,
        recommendedSize: best.row.sizeLabel,
        recommendedVariantId: variant?.id ?? null,
        adjacentAlternative: isBetween && second ? second.row.sizeLabel : null,
        confidencePercent: confidence,
        method: "MEASUREMENT_BASED",
        isRoughEstimate: false,
        isOutOfStock: !best.inStock,
        isOutsideChartRange: false,
        headline: `Recommended: ${best.row.sizeLabel}${!best.inStock ? " (Out of stock)" : ""}`,
        explanation: isBetween && second
          ? `Your ${input.chestCm} cm chest falls between ${best.row.sizeLabel} (${best.row.garmentChestCm} cm garment chest) and ${second.row.sizeLabel} (${second.row.garmentChestCm} cm). We lean ${best.row.sizeLabel} for a ${input.preferredFit.toLowerCase()} fit.`
          : `For your ${input.chestCm} cm chest and ${input.preferredFit.toLowerCase()} preference (target garment chest ~${Math.round(targetGarmentChest)} cm), ${best.row.sizeLabel} (${best.row.garmentChestCm} cm) is the closest match.`,
        confidenceNote: ESTIMATED_SUMMARY,
        disclaimer: PROTOTYPE_DISCLAIMER,
        missingInformation: missingInfo,
        details: [
          `Method: Measurement-based (${chart.name}, garment measurements in cm).`,
          `Applied demo ease: +${ease} cm (${input.preferredFit.toLowerCase()} preference, ${product.cut.toLowerCase()} cut).`,
          `Fabric stretch: ${product.stretchLevel.toLowerCase()} (tightness penalty ${tightnessPenalty}x).`,
          ...(!best.inStock
            ? [`${best.row.sizeLabel} is currently out of stock. Recommendation stays unchanged so you can decide.`]
            : []),
        ],
        candidates: scored.map((s) => ({
          sizeLabel: s.row.sizeLabel,
          distance: Number(s.distance.toFixed(2)),
          inStock: s.inStock,
        })),
      };
    }
  }

  // 3B. Measurement-based method for BOTTOM
  if (product.category === "BOTTOM" && (input.waistCm != null || input.hipCm != null)) {
    const waistEase = BOTTOM_WAIST_EASE_CM[input.preferredFit] + BOTTOM_CUT_EASE_OFFSET_CM[product.cut];
    const hipEase = BOTTOM_HIP_EASE_CM[input.preferredFit] + BOTTOM_CUT_EASE_OFFSET_CM[product.cut];
    const tightnessPenalty = TIGHTNESS_PENALTY_BY_STRETCH[product.stretchLevel];
    const validRows = rows.filter(
      (r) =>
        (input.waistCm == null || r.garmentWaistCm != null) &&
        (input.hipCm == null || r.garmentHipCm != null),
    );

    if (validRows.length > 0) {
      const hasWaist = input.waistCm != null;
      const hasHip = input.hipCm != null;
      const targetWaist = hasWaist ? input.waistCm! + waistEase : null;
      const targetHip = hasHip ? input.hipCm! + hipEase : null;

      if (targetWaist != null) {
        const minW = Math.min(...validRows.map((r) => r.garmentWaistCm!));
        const maxW = Math.max(...validRows.map((r) => r.garmentWaistCm!));
        if (targetWaist < minW - 5 || targetWaist > maxW + 5) {
          return {
            productId: product.id,
            recommendedSize: null,
            recommendedVariantId: null,
            adjacentAlternative: null,
            confidencePercent: null,
            method: "OUT_OF_RANGE",
            isRoughEstimate: false,
            isOutOfStock: false,
            isOutsideChartRange: true,
            headline: "Outside this demo size chart",
            explanation: `Your waist (${input.waistCm} cm) falls outside ${chart.name}'s supported waist range (${minW}–${maxW} cm garment waist).`,
            confidenceNote: "We do not force S or XL when inputs fall outside the supported chart.",
            disclaimer: PROTOTYPE_DISCLAIMER,
            missingInformation: [],
            details: [`Chart garment waist range: ${minW} cm to ${maxW} cm.`],
            candidates: [],
          };
        }
      } else if (targetHip != null) {
        const minH = Math.min(...validRows.map((r) => r.garmentHipCm!));
        const maxH = Math.max(...validRows.map((r) => r.garmentHipCm!));
        if (targetHip < minH - 6 || targetHip > maxH + 6) {
          return {
            productId: product.id,
            recommendedSize: null,
            recommendedVariantId: null,
            adjacentAlternative: null,
            confidencePercent: null,
            method: "OUT_OF_RANGE",
            isRoughEstimate: false,
            isOutOfStock: false,
            isOutsideChartRange: true,
            headline: "Outside this demo size chart",
            explanation: `Your hip (${input.hipCm} cm) falls outside ${chart.name}'s supported hip range (${minH}–${maxH} cm garment hip).`,
            confidenceNote: "We do not force S or XL when inputs fall outside the supported chart.",
            disclaimer: PROTOTYPE_DISCLAIMER,
            missingInformation: [],
            details: [`Chart garment hip range: ${minH} cm to ${maxH} cm.`],
            candidates: [],
          };
        }
      }

      const scored = validRows
        .map((row) => {
          let totalWeight = 0;
          let sum = 0;
          if (targetWaist != null && row.garmentWaistCm != null) {
            const diff = row.garmentWaistCm - targetWaist;
            const wd = diff < 0 ? Math.abs(diff) * tightnessPenalty : Math.abs(diff);
            sum += (wd / 5) * 0.65;
            totalWeight += 0.65;
          }
          if (targetHip != null && row.garmentHipCm != null) {
            const diff = row.garmentHipCm - targetHip;
            const wd = diff < 0 ? Math.abs(diff) * tightnessPenalty : Math.abs(diff);
            sum += (wd / 5.5) * 0.35;
            totalWeight += 0.35;
          }
          return {
            row,
            distance: totalWeight > 0 ? sum / totalWeight : 99,
            inStock: isVariantInStock(product, row.sizeLabel),
          };
        })
        .sort((a, b) => a.distance - b.distance || a.row.sortOrder - b.row.sortOrder);

      const best = scored[0]!;
      const second = scored[1];
      const isBetween = second !== undefined && second.distance - best.distance <= 0.28;
      const gapScore = computeNormalizedGap(best.distance, second?.distance);
      const fitQuality = clamp(1 - best.distance * 0.45, 0.2, 1);
      const completeness = hasWaist && hasHip ? 1 : hasWaist ? 0.78 : 0.65;
      const rawScore = 36 + fitQuality * 26 + gapScore * 12 + completeness * 14 - (isBetween ? 10 : 0);
      const confidence = clamp(roundInt(rawScore), 40, FIT_CONFIDENCE_CAPS.MEASUREMENT_BASED);
      const variant = findVariant(product, best.row.sizeLabel);

      if (!hasWaist) missingInfo.push("Waist (cm) for higher accuracy");
      if (!hasHip) missingInfo.push("Hip (cm) for higher accuracy");

      return {
        productId: product.id,
        recommendedSize: best.row.sizeLabel,
        recommendedVariantId: variant?.id ?? null,
        adjacentAlternative: isBetween && second ? second.row.sizeLabel : null,
        confidencePercent: confidence,
        method: "MEASUREMENT_BASED",
        isRoughEstimate: false,
        isOutOfStock: !best.inStock,
        isOutsideChartRange: false,
        headline: `Recommended: ${best.row.sizeLabel}${!best.inStock ? " (Out of stock)" : ""}`,
        explanation: isBetween && second
          ? `Your bottom measurements sit between ${best.row.sizeLabel} and ${second.row.sizeLabel} on ${chart.name}. We lean ${best.row.sizeLabel} for a ${input.preferredFit.toLowerCase()} fit.`
          : `Matched your ${hasWaist ? `waist (${input.waistCm} cm)` : ""}${hasWaist && hasHip ? " and " : ""}${hasHip ? `hip (${input.hipCm} cm)` : ""} against ${chart.name} garment measurements.`,
        confidenceNote: ESTIMATED_SUMMARY,
        disclaimer: PROTOTYPE_DISCLAIMER,
        missingInformation: missingInfo,
        details: [
          `Method: Measurement-based (${chart.name}, garment measurements in cm).`,
          `Demo ease: waist +${waistEase} cm, hip +${hipEase} cm (${input.preferredFit.toLowerCase()} fit).`,
          `Fabric stretch: ${product.stretchLevel.toLowerCase()} (tightness penalty ${tightnessPenalty}x).`,
          ...(!best.inStock
            ? [`${best.row.sizeLabel} is currently out of stock. Recommendation stays unchanged.`]
            : []),
        ],
        candidates: scored.map((s) => ({
          sizeLabel: s.row.sizeLabel,
          distance: Number(s.distance.toFixed(2)),
          inStock: s.inStock,
        })),
      };
    }
  }

  // 3C. Height/weight-only rough estimate fallback (uses synthetic reference profiles, NOT BMI)
  if (input.heightCm != null && input.weightKg != null) {
    const refRows = rows.filter((r) => r.refHeightCm != null && r.refWeightKg != null);
    if (refRows.length === 0) {
      return {
        productId: product.id,
        recommendedSize: null,
        recommendedVariantId: null,
        adjacentAlternative: null,
        confidencePercent: null,
        method: "INSUFFICIENT_DATA",
        isRoughEstimate: true,
        isOutOfStock: false,
        isOutsideChartRange: false,
        headline: "Add body measurements for this item",
        explanation: `This chart requires ${product.category === "TOP" ? "chest (cm)" : "waist/hip (cm)"} measurements.`,
        confidenceNote: "Reference height/weight profiles are not configured for this chart.",
        disclaimer: PROTOTYPE_DISCLAIMER,
        missingInformation:
          product.category === "TOP" ? ["Chest measurement (cm)"] : ["Waist (cm)", "Hip (cm)"],
        details: [],
        candidates: [],
      };
    }

    const minH = Math.min(...refRows.map((r) => r.refHeightCm!));
    const maxH = Math.max(...refRows.map((r) => r.refHeightCm!));
    const minW = Math.min(...refRows.map((r) => r.refWeightKg!));
    const maxW = Math.max(...refRows.map((r) => r.refWeightKg!));

    const isKids = product.audience === "KIDS";
    const hTol = isKids ? 10 : 12;
    const wTol = isKids ? 8 : 14;
    if (
      input.heightCm < minH - hTol ||
      input.heightCm > maxH + hTol ||
      input.weightKg < minW - wTol ||
      input.weightKg > maxW + wTol
    ) {
      return {
        productId: product.id,
        recommendedSize: null,
        recommendedVariantId: null,
        adjacentAlternative: null,
        confidencePercent: null,
        method: "OUT_OF_RANGE",
        isRoughEstimate: true,
        isOutOfStock: false,
        isOutsideChartRange: true,
        headline: "Outside supported demo reference range",
        explanation: `Height ${input.heightCm} cm / weight ${input.weightKg} kg falls outside ${chart.name}'s synthetic reference profiles (${minH}–${maxH} cm, ${minW}–${maxW} kg).`,
        confidenceNote: "No forced endpoint size is recommended outside the supported chart.",
        disclaimer: PROTOTYPE_DISCLAIMER,
        missingInformation:
          product.category === "TOP" ? ["Chest measurement (cm)"] : ["Waist (cm)", "Hip (cm)"],
        details: ["Add exact body measurements or consult the size chart directly."],
        candidates: [],
      };
    }

    const weightShift = isKids
      ? HW_PREFERRED_FIT_WEIGHT_SHIFT_KG[input.preferredFit] * 0.4
      : HW_PREFERRED_FIT_WEIGHT_SHIFT_KG[input.preferredFit];
    const hScale = isKids ? 11 : 9;
    const wScale = isKids ? 5 : 9;
    const adjustedWeight = input.weightKg + weightShift;
    const scored = refRows
      .map((row) => {
        const hNorm = (input.heightCm! - row.refHeightCm!) / hScale;
        const wNorm = (adjustedWeight - row.refWeightKg!) / wScale;
        const distance = Math.sqrt(hNorm * hNorm * 0.4 + wNorm * wNorm * 0.6);
        return {
          row,
          distance,
          inStock: isVariantInStock(product, row.sizeLabel),
        };
      })
      .sort((a, b) => a.distance - b.distance || a.row.sortOrder - b.row.sortOrder);

    const best = scored[0]!;
    const second = scored[1];
    const isBetween = second !== undefined && second.distance - best.distance <= 0.25;
    const gapScore = computeNormalizedGap(best.distance, second?.distance);
    const fitQuality = clamp(1 - best.distance * 0.4, 0.2, 1);
    const rawScore = 24 + fitQuality * 22 + gapScore * 9 - (isBetween ? 7 : 0);
    // Hard cap at 55% for height/weight-only estimates!
    const confidence = clamp(roundInt(rawScore), 25, FIT_CONFIDENCE_CAPS.HEIGHT_WEIGHT_ONLY);
    const variant = findVariant(product, best.row.sizeLabel);

    const missing =
      product.category === "TOP"
        ? ["Chest measurement (cm)"]
        : ["Waist measurement (cm)", "Hip measurement (cm)"];

    return {
      productId: product.id,
      recommendedSize: best.row.sizeLabel,
      recommendedVariantId: variant?.id ?? null,
      adjacentAlternative: isBetween && second ? second.row.sizeLabel : null,
      confidencePercent: confidence,
      method: "HEIGHT_WEIGHT_ONLY",
      isRoughEstimate: true,
      isOutOfStock: !best.inStock,
      isOutsideChartRange: false,
      headline: `Rough estimate: ${best.row.sizeLabel}${!best.inStock ? " (Out of stock)" : ""}`,
      explanation: `Rough estimate using synthetic height/weight reference profiles for ${chart.name} (${input.preferredFit.toLowerCase()} fit preference). Height and weight alone do not capture exact body dimensions — add ${product.category === "TOP" ? "chest" : "waist/hip"} for a sharper estimate.`,
      confidenceNote: `${ESTIMATED_SUMMARY} Capped at ${FIT_CONFIDENCE_CAPS.HEIGHT_WEIGHT_ONLY}% without garment-relevant measurements.`,
      disclaimer: PROTOTYPE_DISCLAIMER,
      missingInformation: missing,
      details: [
        "Method: Height/weight-only synthetic demo reference (not BMI).",
        `Preferred fit demo adjustment: ${HW_PREFERRED_FIT_WEIGHT_SHIFT_KG[input.preferredFit] >= 0 ? "+" : ""}${HW_PREFERRED_FIT_WEIGHT_SHIFT_KG[input.preferredFit]} kg effective weight reference.`,
        ...(!best.inStock
          ? [`${best.row.sizeLabel} is currently out of stock. Recommendation stays unchanged.`]
          : []),
      ],
      candidates: scored.map((s) => ({
        sizeLabel: s.row.sizeLabel,
        distance: Number(s.distance.toFixed(2)),
        inStock: s.inStock,
      })),
    };
  }

  // 3D. Insufficient inputs
  const missing =
    product.category === "TOP"
      ? ["Height (cm)", "Weight (kg)", "Chest (cm) — optional for higher confidence"]
      : ["Height (cm)", "Weight (kg)", "Waist/Hip (cm) — optional for higher confidence"];

  return {
    productId: product.id,
    recommendedSize: null,
    recommendedVariantId: null,
    adjacentAlternative: null,
    confidencePercent: null,
    method: "INSUFFICIENT_DATA",
    isRoughEstimate: false,
    isOutOfStock: false,
    isOutsideChartRange: false,
    headline: "Add your measurements to check fit",
    explanation: `Enter your height & weight for a rough estimate, or add ${product.category === "TOP" ? "your chest measurement" : "your waist/hip measurements"} for a measurement-based estimate.`,
    confidenceNote: "No estimate computed yet.",
    disclaimer: PROTOTYPE_DISCLAIMER,
    missingInformation: missing,
    details: [],
    candidates: [],
  };
}
