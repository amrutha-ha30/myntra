import { describe, expect, it } from "vitest";
import { evaluateWholeOutfitConfidence } from "@/server/domain/outfit-confidence";
import type { FitProductInput } from "@/server/domain/fit-engine";
import type { SizeChartDTO } from "@/types";

const TOP_CHART: SizeChartDTO = {
  id: "sc-top",
  code: "TOP-STD",
  name: "Standard Top Chart",
  brand: "Kora",
  category: "TOP",
  audience: "MEN",
  sizeSystem: "APPAREL_ALPHA",
  isSyntheticDemo: true,
  notes: null,
  rows: [
    { id: "r1", sizeLabel: "S", sortOrder: 1, garmentChestCm: 96, garmentShoulderCm: 43, garmentLengthCm: 69, garmentWaistCm: null, garmentHipCm: null, garmentInseamCm: null, shoeSizeUk: null, footLengthCm: null, refHeightCm: 168, refWeightKg: 60 },
    { id: "r2", sizeLabel: "M", sortOrder: 2, garmentChestCm: 102, garmentShoulderCm: 45, garmentLengthCm: 71, garmentWaistCm: null, garmentHipCm: null, garmentInseamCm: null, shoeSizeUk: null, footLengthCm: null, refHeightCm: 175, refWeightKg: 70 },
    { id: "r3", sizeLabel: "L", sortOrder: 3, garmentChestCm: 108, garmentShoulderCm: 47, garmentLengthCm: 73, garmentWaistCm: null, garmentHipCm: null, garmentInseamCm: null, shoeSizeUk: null, footLengthCm: null, refHeightCm: 182, refWeightKg: 80 },
  ],
};

const BOTTOM_CHART: SizeChartDTO = {
  id: "sc-bot",
  code: "BOT-STD",
  name: "Standard Bottom Chart",
  brand: "Kora",
  category: "BOTTOM",
  audience: "MEN",
  sizeSystem: "APPAREL_ALPHA",
  isSyntheticDemo: true,
  notes: null,
  rows: [
    { id: "b1", sizeLabel: "S", sortOrder: 1, garmentChestCm: null, garmentShoulderCm: null, garmentLengthCm: null, garmentWaistCm: 76, garmentHipCm: 94, garmentInseamCm: 76, shoeSizeUk: null, footLengthCm: null, refHeightCm: 168, refWeightKg: 60 },
    { id: "b2", sizeLabel: "M", sortOrder: 2, garmentChestCm: null, garmentShoulderCm: null, garmentLengthCm: null, garmentWaistCm: 82, garmentHipCm: 100, garmentInseamCm: 78, shoeSizeUk: null, footLengthCm: null, refHeightCm: 175, refWeightKg: 70 },
    { id: "b3", sizeLabel: "L", sortOrder: 3, garmentChestCm: null, garmentShoulderCm: null, garmentLengthCm: null, garmentWaistCm: 88, garmentHipCm: 106, garmentInseamCm: 80, shoeSizeUk: null, footLengthCm: null, refHeightCm: 182, refWeightKg: 80 },
  ],
};

function makeTop(id: string, stockM: number): FitProductInput {
  return {
    id,
    name: `Top ${id}`,
    brand: "Kora",
    category: "TOP",
    cut: "REGULAR",
    stretchLevel: "LOW",
    sizeChart: TOP_CHART,
    variants: [
      { id: `${id}-s`, sizeLabel: "S", stockQuantity: 5, isActive: true },
      { id: `${id}-m`, sizeLabel: "M", stockQuantity: stockM, isActive: true },
      { id: `${id}-l`, sizeLabel: "L", stockQuantity: 5, isActive: true },
    ],
  };
}

function makeBottom(id: string): FitProductInput {
  return {
    id,
    name: `Bottom ${id}`,
    brand: "Kora",
    category: "BOTTOM",
    cut: "REGULAR",
    stretchLevel: "LOW",
    sizeChart: BOTTOM_CHART,
    variants: [
      { id: `${id}-s`, sizeLabel: "S", stockQuantity: 5, isActive: true },
      { id: `${id}-m`, sizeLabel: "M", stockQuantity: 5, isActive: true },
      { id: `${id}-l`, sizeLabel: "L", stockQuantity: 5, isActive: true },
    ],
  };
}

describe("whole-outfit confidence", () => {
  it("reports LOW_DATA and null confidence when no measurements exist", () => {
    const res = evaluateWholeOutfitConfidence(
      [
        { slot: "TOP", product: makeTop("t1", 5) },
        { slot: "BOTTOM", product: makeBottom("b1") },
      ],
      null,
    );

    expect(res.status).toBe("LOW_DATA");
    expect(res.overallConfidencePercent).toBeNull();
    expect(res.insufficientDataCount).toBe(2);
  });

  it("identifies an out-of-stock recommended item as weakest and suggests an in-stock alternative", () => {
    const res = evaluateWholeOutfitConfidence(
      [
        { slot: "TOP", product: makeTop("t-oos", 0) },
        { slot: "BOTTOM", product: makeBottom("b1") },
      ],
      {
        preferredFit: "REGULAR",
        heightCm: 175,
        weightKg: 70,
        chestCm: 94,
        waistCm: 80,
      },
      [makeTop("t-alt", 4)],
    );

    expect(res.status).toBe("OUT_OF_STOCK");
    expect(res.weakestSlot).toBe("TOP");
    expect(res.weakestProductId).toBe("t-oos");
    const topEval = res.items.find((i) => i.slot === "TOP");
    expect(topEval?.suggestedAlternatives[0]?.productId).toBe("t-alt");
  });

  it("computes honest MEASUREMENT_BASED overall confidence when all items have measurements", () => {
    const res = evaluateWholeOutfitConfidence(
      [
        { slot: "TOP", product: makeTop("t1", 5) },
        { slot: "BOTTOM", product: makeBottom("b1") },
      ],
      {
        preferredFit: "REGULAR",
        heightCm: 175,
        weightKg: 70,
        chestCm: 94,
        waistCm: 80,
        hipCm: 93,
      },
    );

    expect(res.status).toBe("MEASURED");
    expect(res.measurementBasedCount).toBe(2);
    expect(res.overallConfidencePercent).toBeGreaterThanOrEqual(50);
    expect(res.overallConfidencePercent).toBeLessThanOrEqual(85);
  });
});
