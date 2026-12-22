import { describe, expect, it } from "vitest";
import {
  buildCombinationKey,
  suggestOutfit,
  type OutfitEngineProduct,
} from "@/server/domain/outfit-engine";

function makeProduct(overrides: Partial<OutfitEngineProduct> & Pick<OutfitEngineProduct, "id" | "name" | "category" | "pricePaise">): OutfitEngineProduct {
  return {
    brand: "Demo Brand",
    occasions: ["OFFICE"],
    colorFamily: "NEUTRAL",
    pattern: "SOLID",
    formality: "FORMAL",
    isActive: true,
    variants: [
      { id: `${overrides.id}-m`, sizeLabel: "M", stockQuantity: 5, isActive: true },
      { id: `${overrides.id}-l`, sizeLabel: "L", stockQuantity: 5, isActive: true },
    ],
    ...overrides,
  };
}

const baseCatalog: OutfitEngineProduct[] = [
  makeProduct({
    id: "top-1",
    name: "Crisp White Shirt",
    category: "TOP",
    pricePaise: 80000,
    colorFamily: "WHITE_CREAM",
    occasions: ["OFFICE", "CASUAL"],
  }),
  makeProduct({
    id: "top-2",
    name: "Sky Pinstripe Shirt",
    category: "TOP",
    pricePaise: 90000,
    colorFamily: "BLUE_NAVY",
    pattern: "STRIPE",
    occasions: ["OFFICE"],
  }),
  makeProduct({
    id: "top-ethnic",
    name: "Ivory Festive Kurta",
    category: "TOP",
    pricePaise: 150000,
    colorFamily: "WHITE_CREAM",
    pattern: "EMBROIDERED",
    formality: "FESTIVE",
    occasions: ["ETHNIC"],
  }),
  makeProduct({
    id: "bot-1",
    name: "Charcoal Trousers",
    category: "BOTTOM",
    pricePaise: 90000,
    colorFamily: "BLACK_CHARCOAL",
    occasions: ["OFFICE"],
  }),
  makeProduct({
    id: "bot-2",
    name: "Stone Chinos",
    category: "BOTTOM",
    pricePaise: 85000,
    colorFamily: "NEUTRAL",
    formality: "SMART_CASUAL",
    occasions: ["OFFICE", "CASUAL"],
  }),
  makeProduct({
    id: "acc-1",
    name: "Black Leather Belt",
    category: "ACCESSORY",
    pricePaise: 60000,
    colorFamily: "BLACK_CHARCOAL",
    occasions: ["OFFICE"],
    variants: [{ id: "acc-1-os", sizeLabel: "ONE_SIZE", stockQuantity: 10, isActive: true }],
  }),
  makeProduct({
    id: "acc-2",
    name: "Navy Pocket Square",
    category: "ACCESSORY",
    pricePaise: 40000,
    colorFamily: "BLUE_NAVY",
    occasions: ["OFFICE"],
    variants: [{ id: "acc-2-os", sizeLabel: "ONE_SIZE", stockQuantity: 10, isActive: true }],
  }),
  makeProduct({
    id: "shoe-oos",
    name: "Sold-out Loafers",
    category: "FOOTWEAR",
    pricePaise: 70000,
    occasions: ["OFFICE"],
    variants: [{ id: "shoe-oos-8", sizeLabel: "8", stockQuantity: 0, isActive: true }],
  }),
  makeProduct({
    id: "shoe-ok",
    name: "Black Work Flats",
    category: "FOOTWEAR",
    pricePaise: 75000,
    colorFamily: "BLACK_CHARCOAL",
    occasions: ["OFFICE"],
    variants: [{ id: "shoe-ok-8", sizeLabel: "8", stockQuantity: 4, isActive: true }],
  }),
];

describe("Outfit Engine (Lock & Remix)", () => {
  it("finds a valid office outfit under ₹2,500 and preserves locked product and variant", () => {
    const res = suggestOutfit({
      catalog: baseCatalog,
      occasion: "OFFICE",
      budgetPaise: 250000,
      thirdSlotType: "ACCESSORY",
      currentItems: [
        { slot: "TOP", productId: "top-1", selectedVariantId: "top-1-m", isLocked: true },
      ],
      mode: "INITIAL",
    });

    expect(res.status).toBe("MATCH");
    expect(res.items).toHaveLength(3);
    expect(res.totalPricePaise!).toBeLessThanOrEqual(250000);
    const top = res.items!.find((i) => i.slot === "TOP")!;
    expect(top.productId).toBe("top-1");
    expect(top.selectedVariantId).toBe("top-1-m");
    expect(top.isLocked).toBe(true);
    expect(res.explanations.some((e) => e.toLowerCase().includes("office"))).toBe(true);
    expect(res.explanations.some((e) => e.toLowerCase().includes("budget"))).toBe(true);
  });

  it("cycles to a distinct alternative on REMIX while keeping locked item fixed", () => {
    const first = suggestOutfit({
      catalog: baseCatalog,
      occasion: "OFFICE",
      budgetPaise: 250000,
      thirdSlotType: "ACCESSORY",
      currentItems: [{ slot: "TOP", productId: "top-1", isLocked: true }],
      mode: "INITIAL",
    });
    expect(first.status).toBe("MATCH");

    const second = suggestOutfit({
      catalog: baseCatalog,
      occasion: "OFFICE",
      budgetPaise: 250000,
      thirdSlotType: "ACCESSORY",
      currentItems: first.items!,
      excludedCombinationKeys: [first.combinationKey!],
      mode: "REMIX",
    });

    expect(second.status).toBe("MATCH");
    expect(second.combinationKey).not.toBe(first.combinationKey);
    expect(second.items!.find((i) => i.slot === "TOP")!.productId).toBe("top-1");
  });

  it("returns CONFLICT when a locked item does not match the selected occasion", () => {
    const res = suggestOutfit({
      catalog: baseCatalog,
      occasion: "OFFICE",
      budgetPaise: 250000,
      thirdSlotType: "ACCESSORY",
      currentItems: [{ slot: "TOP", productId: "top-ethnic", isLocked: true }],
      mode: "REMIX",
    });

    expect(res.status).toBe("CONFLICT");
    expect(res.conflictSlot).toBe("TOP");
    expect(res.items).toBeNull();
  });

  it("returns CONFLICT when locked variant is out of stock", () => {
    const res = suggestOutfit({
      catalog: baseCatalog,
      occasion: "OFFICE",
      budgetPaise: 300000,
      thirdSlotType: "FOOTWEAR",
      currentItems: [
        { slot: "THIRD", productId: "shoe-oos", selectedVariantId: "shoe-oos-8", isLocked: true },
      ],
      mode: "REMIX",
    });

    expect(res.status).toBe("CONFLICT");
    expect(res.conflictSlot).toBe("THIRD");
  });

  it("returns NO_MATCH with concrete budget suggestion when budget is too low", () => {
    const res = suggestOutfit({
      catalog: baseCatalog,
      occasion: "OFFICE",
      budgetPaise: 120000, // ₹1,200
      thirdSlotType: "ACCESSORY",
      currentItems: [],
      mode: "INITIAL",
    });

    expect(res.status).toBe("NO_MATCH");
    expect(res.items).toBeNull();
    expect(res.suggestions.some((s) => s.includes("Increase your budget"))).toBe(true);
  });

  it("excludes out-of-stock candidates from third slot automatically", () => {
    const res = suggestOutfit({
      catalog: baseCatalog,
      occasion: "OFFICE",
      budgetPaise: 260000,
      thirdSlotType: "FOOTWEAR",
      currentItems: [],
      mode: "INITIAL",
    });

    expect(res.status).toBe("MATCH");
    expect(res.items!.find((i) => i.slot === "THIRD")!.productId).toBe("shoe-ok");
  });

  it("uses deterministic tie-breaking across repeated runs", () => {
    const a = suggestOutfit({
      catalog: baseCatalog,
      occasion: "OFFICE",
      budgetPaise: 250000,
      thirdSlotType: "ACCESSORY",
      currentItems: [],
      mode: "INITIAL",
    });
    const b = suggestOutfit({
      catalog: [...baseCatalog].reverse(),
      occasion: "OFFICE",
      budgetPaise: 250000,
      thirdSlotType: "ACCESSORY",
      currentItems: [],
      mode: "INITIAL",
    });

    expect(a.combinationKey).toBe(b.combinationKey);
    expect(a.score).toBe(b.score);
  });

  it("returns ONLY_CURRENT_VALID when all slots are locked", () => {
    const res = suggestOutfit({
      catalog: baseCatalog,
      occasion: "OFFICE",
      budgetPaise: 250000,
      thirdSlotType: "ACCESSORY",
      currentItems: [
        { slot: "TOP", productId: "top-1", isLocked: true },
        { slot: "BOTTOM", productId: "bot-1", isLocked: true },
        { slot: "THIRD", productId: "acc-1", isLocked: true },
      ],
      mode: "REMIX",
    });

    expect(res.status).toBe("ONLY_CURRENT_VALID");
    expect(res.combinationKey).toBe(buildCombinationKey("top-1", "bot-1", "acc-1"));
  });
});
