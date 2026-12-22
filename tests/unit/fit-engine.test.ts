import { describe, expect, it } from "vitest";
import { recommendFit, type FitProductInput } from "@/server/domain/fit-engine";
import type { SizeChartDTO } from "@/types";

const topChart: SizeChartDTO = {
  id: "chart-top-1",
  code: "TOP_WORKWEAR_SLIM",
  name: "Workwear Tops",
  brand: "Kora Thread",
  category: "TOP",
  audience: "MEN",
  sizeSystem: "APPAREL_ALPHA",
  isSyntheticDemo: true,
  notes: "Demo chart",
  rows: [
    { id: "r1", sizeLabel: "S", sortOrder: 1, garmentChestCm: 98, garmentShoulderCm: 43, garmentLengthCm: 71, garmentWaistCm: null, garmentHipCm: null, garmentInseamCm: null, shoeSizeUk: null, footLengthCm: null, refHeightCm: 168, refWeightKg: 60 },
    { id: "r2", sizeLabel: "M", sortOrder: 2, garmentChestCm: 104, garmentShoulderCm: 45, garmentLengthCm: 73, garmentWaistCm: null, garmentHipCm: null, garmentInseamCm: null, shoeSizeUk: null, footLengthCm: null, refHeightCm: 174, refWeightKg: 69 },
    { id: "r3", sizeLabel: "L", sortOrder: 3, garmentChestCm: 110, garmentShoulderCm: 47, garmentLengthCm: 75, garmentWaistCm: null, garmentHipCm: null, garmentInseamCm: null, shoeSizeUk: null, footLengthCm: null, refHeightCm: 180, refWeightKg: 79 },
    { id: "r4", sizeLabel: "XL", sortOrder: 4, garmentChestCm: 116, garmentShoulderCm: 49, garmentLengthCm: 77, garmentWaistCm: null, garmentHipCm: null, garmentInseamCm: null, shoeSizeUk: null, footLengthCm: null, refHeightCm: 185, refWeightKg: 89 },
  ],
};

const shoeChart: SizeChartDTO = {
  id: "chart-shoe-1",
  code: "FOOTWEAR_UK_STD",
  name: "Standard UK Footwear",
  brand: "PaceCraft",
  category: "FOOTWEAR",
  audience: "MEN",
  sizeSystem: "FOOTWEAR_UK",
  isSyntheticDemo: true,
  notes: "UK sizes",
  rows: [
    { id: "s6", sizeLabel: "6", sortOrder: 1, garmentChestCm: null, garmentShoulderCm: null, garmentLengthCm: null, garmentWaistCm: null, garmentHipCm: null, garmentInseamCm: null, shoeSizeUk: 6, footLengthCm: 24.8, refHeightCm: null, refWeightKg: null },
    { id: "s7", sizeLabel: "7", sortOrder: 2, garmentChestCm: null, garmentShoulderCm: null, garmentLengthCm: null, garmentWaistCm: null, garmentHipCm: null, garmentInseamCm: null, shoeSizeUk: 7, footLengthCm: 25.6, refHeightCm: null, refWeightKg: null },
    { id: "s8", sizeLabel: "8", sortOrder: 3, garmentChestCm: null, garmentShoulderCm: null, garmentLengthCm: null, garmentWaistCm: null, garmentHipCm: null, garmentInseamCm: null, shoeSizeUk: 8, footLengthCm: 26.4, refHeightCm: null, refWeightKg: null },
    { id: "s9", sizeLabel: "9", sortOrder: 4, garmentChestCm: null, garmentShoulderCm: null, garmentLengthCm: null, garmentWaistCm: null, garmentHipCm: null, garmentInseamCm: null, shoeSizeUk: 9, footLengthCm: 27.3, refHeightCm: null, refWeightKg: null },
  ],
};

const shirtProduct: FitProductInput = {
  id: "prod-shirt",
  name: "Sky Pinstripe Shirt",
  brand: "Kora Thread",
  category: "TOP",
  cut: "SLIM",
  stretchLevel: "NONE",
  sizeChart: topChart,
  variants: [
    { id: "v-s", sizeLabel: "S", stockQuantity: 5, isActive: true },
    { id: "v-m", sizeLabel: "M", stockQuantity: 0, isActive: true }, // Out of stock!
    { id: "v-l", sizeLabel: "L", stockQuantity: 5, isActive: true },
    { id: "v-xl", sizeLabel: "XL", stockQuantity: 5, isActive: true },
  ],
};

const shoeProduct: FitProductInput = {
  id: "prod-shoe",
  name: "Derby Shoes",
  brand: "PaceCraft",
  category: "FOOTWEAR",
  cut: "STANDARD",
  stretchLevel: "NONE",
  sizeChart: shoeChart,
  variants: [
    { id: "sh-6", sizeLabel: "6", stockQuantity: 3, isActive: true },
    { id: "sh-7", sizeLabel: "7", stockQuantity: 3, isActive: true },
    { id: "sh-8", sizeLabel: "8", stockQuantity: 3, isActive: true },
    { id: "sh-9", sizeLabel: "9", stockQuantity: 3, isActive: true },
  ],
};

const accessoryProduct: FitProductInput = {
  id: "prod-belt",
  name: "Leather Belt",
  brand: "Kora Thread",
  category: "ACCESSORY",
  cut: "STANDARD",
  stretchLevel: "NONE",
  sizeChart: null,
  variants: [{ id: "acc-os", sizeLabel: "ONE_SIZE", stockQuantity: 10, isActive: true }],
};

describe("Fit Engine", () => {
  it("uses measurement-based method and caps confidence at 85%", () => {
    const res = recommendFit(shirtProduct, {
      heightCm: 174,
      weightKg: 69,
      chestCm: 97,
      preferredFit: "REGULAR",
    });

    expect(res.method).toBe("MEASUREMENT_BASED");
    expect(res.isRoughEstimate).toBe(false);
    expect(res.confidencePercent).not.toBeNull();
    expect(res.confidencePercent!).toBeLessThanOrEqual(85);
    expect(res.recommendedSize).toBe("M");
  });

  it("preserves recommended size even when that size is out of stock", () => {
    const res = recommendFit(shirtProduct, {
      heightCm: 174,
      weightKg: 69,
      chestCm: 97,
      preferredFit: "REGULAR",
    });

    expect(res.recommendedSize).toBe("M");
    expect(res.isOutOfStock).toBe(true);
  });

  it("caps height/weight-only estimate at 55% and marks as rough estimate", () => {
    const res = recommendFit(shirtProduct, {
      heightCm: 174,
      weightKg: 69,
      preferredFit: "REGULAR",
    });

    expect(res.method).toBe("HEIGHT_WEIGHT_ONLY");
    expect(res.isRoughEstimate).toBe(true);
    expect(res.confidencePercent).not.toBeNull();
    expect(res.confidencePercent!).toBeLessThanOrEqual(55);
  });

  it("responds to preferred fit changes", () => {
    const slim = recommendFit(shirtProduct, {
      chestCm: 100,
      preferredFit: "SLIM",
    });
    const relaxed = recommendFit(shirtProduct, {
      chestCm: 100,
      preferredFit: "RELAXED",
    });

    expect(slim.recommendedSize).not.toBe(relaxed.recommendedSize);
  });

  it("does not force endpoint size when shopper is outside chart range", () => {
    const res = recommendFit(shirtProduct, {
      chestCm: 145,
      preferredFit: "RELAXED",
    });

    expect(res.method).toBe("OUT_OF_RANGE");
    expect(res.recommendedSize).toBeNull();
    expect(res.confidencePercent).toBeNull();
    expect(res.isOutsideChartRange).toBe(true);
  });

  it("flags adjacent-size ambiguity when shopper sits between two sizes", () => {
    const res = recommendFit(shirtProduct, {
      chestCm: 99,
      preferredFit: "REGULAR",
    });

    expect(res.method).toBe("MEASUREMENT_BASED");
    // Target chest = 99 + 8 - 1 = 106 cm -> right between M (104) and L (110)
    expect(res.adjacentAlternative).not.toBeNull();
  });

  it("never infers footwear size from height and weight", () => {
    const res = recommendFit(shoeProduct, {
      heightCm: 178,
      weightKg: 75,
      preferredFit: "REGULAR",
    });

    expect(res.method).toBe("INSUFFICIENT_DATA");
    expect(res.recommendedSize).toBeNull();
    expect(res.confidencePercent).toBeNull();
  });

  it("matches supplied UK shoe size accurately", () => {
    const res = recommendFit(shoeProduct, {
      usualShoeSize: 8,
      preferredFit: "REGULAR",
    });

    expect(res.method).toBe("FOOTWEAR_SUPPLIED");
    expect(res.recommendedSize).toBe("8");
    expect(res.confidencePercent!).toBeLessThanOrEqual(85);
  });

  it("does not fabricate a confidence percentage for one-size accessories", () => {
    const res = recommendFit(accessoryProduct, {
      preferredFit: "REGULAR",
    });

    expect(res.method).toBe("ONE_SIZE_STANDARD");
    expect(res.recommendedSize).toBe("ONE_SIZE");
    expect(res.confidencePercent).toBeNull();
  });
});
