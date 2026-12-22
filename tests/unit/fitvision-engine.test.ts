import { describe, expect, it } from "vitest";
import {
  classifyBodyProportions,
  generateFitVisionRecommendations,
} from "@/server/domain/fitvision-engine";
import type { ProductSummaryDTO } from "@/types";

function makeProduct(overrides: Partial<ProductSummaryDTO>): ProductSummaryDTO {
  const id = overrides.id ?? "p-1";
  return {
    id,
    slug: overrides.slug ?? id,
    name: overrides.name ?? `Product ${id}`,
    brand: overrides.brand ?? "TestBrand",
    description: "Test description",
    category: overrides.category ?? "TOP",
    audience: overrides.audience ?? "MEN",
    occasions: overrides.occasions ?? ["OFFICE", "CASUAL"],
    pricePaise: overrides.pricePaise ?? 100_000,
    compareAtPricePaise: null,
    images: [`/products/${id}.svg`],
    imageAlt: `Image of ${id}`,
    primaryColor: overrides.primaryColor ?? "White",
    colorFamily: overrides.colorFamily ?? "WHITE_CREAM",
    pattern: overrides.pattern ?? "SOLID",
    formality: overrides.formality ?? "SMART_CASUAL",
    cut: overrides.cut ?? "REGULAR",
    fabric: "Cotton",
    stretchLevel: "LOW",
    isActive: overrides.isActive ?? true,
    isFeatured: false,
    demoScenarioTag: null,
    inStock: overrides.inStock ?? true,
    availableSizes: ["M"],
    variants: overrides.variants ?? [
      { id: `${id}-m`, productId: id, sizeLabel: "M", stockQuantity: 5, isActive: true },
    ],
  };
}

const sampleCatalog: ProductSummaryDTO[] = [
  makeProduct({ id: "t1", category: "TOP", primaryColor: "White", colorFamily: "WHITE_CREAM", cut: "SLIM", pricePaise: 90_000 }),
  makeProduct({ id: "t2", category: "TOP", primaryColor: "Navy", colorFamily: "BLUE_NAVY", cut: "RELAXED", pattern: "STRIPE", pricePaise: 110_000 }),
  makeProduct({ id: "t3", category: "TOP", primaryColor: "Olive", colorFamily: "GREEN_OLIVE", cut: "REGULAR", pricePaise: 100_000 }),
  makeProduct({ id: "t4", category: "TOP", primaryColor: "Maroon", colorFamily: "PINK_MAROON", cut: "REGULAR", pricePaise: 95_000, variants: [{ id: "t4-m", productId: "t4", sizeLabel: "M", stockQuantity: 0, isActive: true }] }),
  makeProduct({ id: "b1", category: "BOTTOM", primaryColor: "Charcoal", colorFamily: "BLACK_CHARCOAL", cut: "REGULAR", pricePaise: 110_000 }),
  makeProduct({ id: "b2", category: "BOTTOM", primaryColor: "Stone", colorFamily: "NEUTRAL", cut: "RELAXED", pricePaise: 120_000 }),
  makeProduct({ id: "b3", category: "BOTTOM", primaryColor: "Navy", colorFamily: "BLUE_NAVY", cut: "SLIM", pricePaise: 130_000 }),
  makeProduct({ id: "a1", category: "ACCESSORY", primaryColor: "Black", colorFamily: "BLACK_CHARCOAL", cut: "STANDARD", pricePaise: 40_000 }),
  makeProduct({ id: "f1", category: "FOOTWEAR", primaryColor: "Tan", colorFamily: "EARTH_BROWN", cut: "STANDARD", pricePaise: 150_000 }),
];

describe("classifyBodyProportions", () => {
  it("classifies broad shoulders and longer torso estimates with disclaimer", () => {
    const profile = classifyBodyProportions(1.24, 0.93, 0.85);
    expect(profile.frameType).toBe("BROAD_SHOULDERS");
    expect(profile.torsoType).toBe("LONG_TORSO");
    expect(profile.disclaimer).toContain("not exact body measurements");
  });

  it("classifies balanced and lower-emphasis frames", () => {
    expect(classifyBodyProportions(1.02, 0.8, 0.9).frameType).toBe("BALANCED");
    expect(classifyBodyProportions(0.86, 0.68, 0.8).frameType).toBe("LOWER_EMPHASIS");
    expect(classifyBodyProportions(0.86, 0.68, 0.8).torsoType).toBe("LONG_LEGS");
  });
});

describe("generateFitVisionRecommendations", () => {
  it("returns 3 diverse in-stock outfits strictly within budget", () => {
    const bodyProfile = classifyBodyProportions(1.22, 0.82, 0.9);
    const res = generateFitVisionRecommendations({
      catalog: sampleCatalog,
      bodyProfile,
      preferredFit: "RELAXED",
      occasion: "OFFICE",
      budgetPaise: 300_000,
      preferredColors: ["BLUE_NAVY"],
      thirdSlotType: "ANY",
    });

    expect(res.status).toBe("OK");
    expect(res.recommendations).toHaveLength(3);
    for (const rec of res.recommendations) {
      expect(rec.totalPricePaise).toBeLessThanOrEqual(300_000);
      expect(rec.items).toHaveLength(3);
      expect(rec.items.some((i) => i.productId === "t4")).toBe(false); // out-of-stock excluded
      expect(rec.explanations.length).toBeGreaterThan(0);
    }
  });

  it("returns NO_MATCH when budget cannot cover any valid combination", () => {
    const res = generateFitVisionRecommendations({
      catalog: sampleCatalog,
      bodyProfile: null,
      preferredFit: "REGULAR",
      occasion: "OFFICE",
      budgetPaise: 100_000,
      preferredColors: [],
      thirdSlotType: "FOOTWEAR",
    });

    expect(res.status).toBe("NO_MATCH");
    expect(res.recommendations).toHaveLength(0);
    expect(res.suggestions.length).toBeGreaterThan(0);
  });
});
