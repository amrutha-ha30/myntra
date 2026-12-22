import { describe, expect, it } from "vitest";
import type { ProductSummaryDTO } from "@/types";
import {
  TRYON_CATEGORY_CAPABILITIES,
  TRYON_SLOT_ORDER,
  buildInitialTryOnSelections,
  computeSelectedOutfitTotalPaise,
  getSelectableTryOnProducts,
  resolveTryOnGenerationMode,
} from "@/lib/fitvision-tryon-capabilities";

function makeProduct(
  overrides: Partial<ProductSummaryDTO> & Pick<ProductSummaryDTO, "id" | "category" | "pricePaise">,
): ProductSummaryDTO {
  return {
    slug: overrides.id,
    name: `Product ${overrides.id}`,
    brand: "Demo Brand",
    description: "Test product",
    audience: "MEN",
    occasions: ["CASUAL"],
    compareAtPricePaise: null,
    images: ["/products/placeholder.svg"],
    imageAlt: `Alt ${overrides.id}`,
    primaryColor: "White",
    colorFamily: "WHITE_CREAM",
    pattern: "SOLID",
    formality: "CASUAL",
    cut: "REGULAR",
    fabric: "Cotton",
    stretchLevel: "NONE",
    isActive: true,
    isFeatured: false,
    demoScenarioTag: null,
    inStock: true,
    availableSizes: ["M"],
    variants: [],
    ...overrides,
  };
}

describe("fitvision try-on capabilities", () => {
  it("exposes TOP, BOTTOM, and FOOTWEAR in order", () => {
    expect(TRYON_SLOT_ORDER).toEqual(["TOP", "BOTTOM", "FOOTWEAR"]);
  });

  it("marks TOP, BOTTOM, and FOOTWEAR as supported via verified free ZeroGPU models", () => {
    for (const slot of TRYON_SLOT_ORDER) {
      expect(TRYON_CATEGORY_CAPABILITIES[slot].supported).toBe(true);
      expect(TRYON_CATEGORY_CAPABILITIES[slot].status).toBe("available");
      expect(TRYON_CATEGORY_CAPABILITIES[slot].providerLabel.length).toBeGreaterThan(0);
    }
  });

  it("resolves generation mode accurately from selected slots", () => {
    expect(
      resolveTryOnGenerationMode({ TOP: "t1", BOTTOM: "b1", FOOTWEAR: "f1" }),
    ).toBe("full_outfit");
    expect(
      resolveTryOnGenerationMode({ TOP: "t1", BOTTOM: "b1", FOOTWEAR: "" }),
    ).toBe("multi_category");
    expect(
      resolveTryOnGenerationMode({ TOP: "", BOTTOM: "", FOOTWEAR: "f1" }),
    ).toBe("multi_category");
    expect(
      resolveTryOnGenerationMode({ TOP: "t1", BOTTOM: "", FOOTWEAR: "" }),
    ).toBe("single_top");
    expect(
      resolveTryOnGenerationMode({ TOP: "", BOTTOM: "", FOOTWEAR: "" }),
    ).toBe("none");
  });

  it("filters active products by requested category and ignores accessories/inactive items", () => {
    const catalog = [
      makeProduct({ id: "t1", category: "TOP", pricePaise: 99900 }),
      makeProduct({ id: "t-off", category: "TOP", pricePaise: 129900, isActive: false }),
      makeProduct({ id: "b1", category: "BOTTOM", pricePaise: 199900 }),
      makeProduct({ id: "f1", category: "FOOTWEAR", pricePaise: 249900 }),
      makeProduct({ id: "a1", category: "ACCESSORY", pricePaise: 59900 }),
    ];

    expect(getSelectableTryOnProducts(catalog, "TOP").map((p) => p.id)).toEqual(["t1"]);
    expect(getSelectableTryOnProducts(catalog, "BOTTOM").map((p) => p.id)).toEqual(["b1"]);
    expect(getSelectableTryOnProducts(catalog, "FOOTWEAR").map((p) => p.id)).toEqual(["f1"]);
  });

  it("builds initial selections for all three slots independently", () => {
    const catalog = [
      makeProduct({ id: "t1", category: "TOP", pricePaise: 100000 }),
      makeProduct({ id: "b1", category: "BOTTOM", pricePaise: 150000 }),
      makeProduct({ id: "f1", category: "FOOTWEAR", pricePaise: 200000 }),
    ];

    expect(buildInitialTryOnSelections(catalog)).toEqual({
      TOP: "t1",
      BOTTOM: "b1",
      FOOTWEAR: "f1",
    });

    expect(buildInitialTryOnSelections([])).toEqual({
      TOP: "",
      BOTTOM: "",
      FOOTWEAR: "",
    });
  });

  it("sums integer paise for selected outfit items", () => {
    const top = makeProduct({ id: "t1", category: "TOP", pricePaise: 99900 });
    const bottom = makeProduct({ id: "b1", category: "BOTTOM", pricePaise: 189900 });
    const footwear = makeProduct({ id: "f1", category: "FOOTWEAR", pricePaise: 249900 });

    expect(computeSelectedOutfitTotalPaise([top, bottom, footwear])).toBe(539700);
    expect(computeSelectedOutfitTotalPaise([top, null, undefined])).toBe(99900);
    expect(computeSelectedOutfitTotalPaise([])).toBe(0);
  });
});
