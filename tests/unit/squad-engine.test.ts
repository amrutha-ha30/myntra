import { describe, expect, it } from "vitest";
import {
  scoreGroupHarmony,
  styleEveryone,
  type SquadHarmonyParticipantInput,
} from "@/server/domain/squad-engine";
import type { Audience, ColorFamily, ProductCategory, ProductDetailDTO } from "@/types";

function makeProduct(opts: {
  id: string;
  name: string;
  category: ProductCategory;
  audience: Audience;
  colorFamily: ColorFamily;
  primaryColor: string;
  pricePaise: number;
  sizes?: string[];
  occasions?: ProductDetailDTO["occasions"];
}): ProductDetailDTO {
  const sizes = opts.sizes ?? (opts.category === "ACCESSORY" ? ["ONE_SIZE"] : ["S", "M", "L"]);
  return {
    id: opts.id,
    slug: opts.id,
    name: opts.name,
    brand: "IndiLoom",
    description: "Demo wedding item",
    category: opts.category,
    audience: opts.audience,
    occasions: opts.occasions ?? ["ETHNIC", "PARTY"],
    pricePaise: opts.pricePaise,
    compareAtPricePaise: null,
    images: [`/products/${opts.id}.svg`],
    imageAlt: opts.name,
    primaryColor: opts.primaryColor,
    colorFamily: opts.colorFamily,
    pattern: "EMBROIDERED",
    formality: "FESTIVE",
    cut: "REGULAR",
    fabric: "Silk Blend",
    stretchLevel: "NONE",
    isActive: true,
    isFeatured: false,
    demoScenarioTag: null,
    inStock: true,
    availableSizes: sizes,
    variants: sizes.map((s) => ({
      id: `${opts.id}-${s}`,
      productId: opts.id,
      sizeLabel: s,
      stockQuantity: 10,
      isActive: true,
    })),
    sizeChart: null,
  };
}

describe("squad-engine harmony scoring & styling", () => {
  const palette: ColorFamily[] = ["PINK_MAROON", "FESTIVE_GOLD", "WHITE_CREAM"];

  const catalog: ProductDetailDTO[] = [
    // Men
    makeProduct({ id: "m-top-1", name: "Maroon Sherwani", category: "TOP", audience: "MEN", colorFamily: "PINK_MAROON", primaryColor: "Maroon", pricePaise: 300_000 }),
    makeProduct({ id: "m-top-2", name: "Ivory Kurta", category: "TOP", audience: "MEN", colorFamily: "WHITE_CREAM", primaryColor: "Ivory", pricePaise: 180_000 }),
    makeProduct({ id: "m-bot-1", name: "Cream Churidar", category: "BOTTOM", audience: "MEN", colorFamily: "WHITE_CREAM", primaryColor: "Cream", pricePaise: 90_000 }),
    makeProduct({ id: "m-shoe-1", name: "Gold Juttis", category: "FOOTWEAR", audience: "MEN", colorFamily: "FESTIVE_GOLD", primaryColor: "Gold", pricePaise: 110_000, sizes: ["7", "8", "9"] }),
    // Women
    makeProduct({ id: "w-top-1", name: "Rose Kurti", category: "TOP", audience: "WOMEN", colorFamily: "PINK_MAROON", primaryColor: "Rose", pricePaise: 150_000 }),
    makeProduct({ id: "w-top-2", name: "Maroon Brocade Kurta", category: "TOP", audience: "WOMEN", colorFamily: "PINK_MAROON", primaryColor: "Maroon", pricePaise: 220_000 }),
    makeProduct({ id: "w-bot-1", name: "Gold Skirt", category: "BOTTOM", audience: "WOMEN", colorFamily: "FESTIVE_GOLD", primaryColor: "Gold", pricePaise: 140_000 }),
    makeProduct({ id: "w-bot-2", name: "Cream Palazzo", category: "BOTTOM", audience: "WOMEN", colorFamily: "WHITE_CREAM", primaryColor: "Cream", pricePaise: 90_000 }),
    makeProduct({ id: "w-shoe-1", name: "Gold Mojaris", category: "FOOTWEAR", audience: "WOMEN", colorFamily: "FESTIVE_GOLD", primaryColor: "Gold", pricePaise: 110_000, sizes: ["4", "5", "6"] }),
    // Kids
    makeProduct({ id: "k-top-1", name: "Kids Maroon Sherwani", category: "TOP", audience: "KIDS", colorFamily: "PINK_MAROON", primaryColor: "Maroon", pricePaise: 140_000, sizes: ["6Y", "8Y", "10Y"] }),
    makeProduct({ id: "k-bot-1", name: "Kids Gold Dhoti", category: "BOTTOM", audience: "KIDS", colorFamily: "FESTIVE_GOLD", primaryColor: "Gold", pricePaise: 80_000, sizes: ["6Y", "8Y", "10Y"] }),
    makeProduct({ id: "k-acc-1", name: "Kids Gold Stole", category: "ACCESSORY", audience: "KIDS", colorFamily: "FESTIVE_GOLD", primaryColor: "Gold", pricePaise: 45_000 }),
    // Off-palette clash item
    makeProduct({ id: "m-top-clash", name: "Olive Casual Top", category: "TOP", audience: "MEN", colorFamily: "GREEN_OLIVE", primaryColor: "Olive", pricePaise: 90_000 }),
  ];

  it("styles 5 diverse participants respecting audience, budget, and explicit sizes", () => {
    const participants = [
      { id: "p1", displayName: "Riya", audience: "WOMEN" as const, budgetPaise: 500_000, fit: { preferredFit: "REGULAR" as const, sizeLabel: "M" } },
      { id: "p2", displayName: "Priya", audience: "WOMEN" as const, budgetPaise: 500_000, fit: { preferredFit: "REGULAR" as const, sizeLabel: "S" } },
      { id: "p3", displayName: "Dad", audience: "MEN" as const, budgetPaise: 600_000, fit: { preferredFit: "REGULAR" as const, sizeLabel: "L" } },
      { id: "p4", displayName: "Vikram", audience: "MEN" as const, budgetPaise: 450_000, fit: { preferredFit: "REGULAR" as const, sizeLabel: "M" } },
      { id: "p5", displayName: "Aarav", audience: "KIDS" as const, budgetPaise: 300_000, fit: { preferredFit: "REGULAR" as const, sizeLabel: "8Y" } },
    ];

    const styled = styleEveryone({
      participants,
      palette,
      occasion: "ETHNIC",
      catalog,
    });

    expect(styled).toHaveLength(5);
    for (const s of styled) {
      expect(s.items).toHaveLength(3);
      expect(s.withinBudget).toBe(true);
    }

    // Men should get distinct tops (avoiding duplicate hero pieces)
    const dadTop = styled.find((s) => s.participantId === "p3")!.items.find((i) => i.slot === "TOP")!;
    const vikramTop = styled.find((s) => s.participantId === "p4")!.items.find((i) => i.slot === "TOP")!;
    expect(dadTop.productId).not.toBe(vikramTop.productId);

    // Kid should receive size 8Y variant
    const kidTop = styled.find((s) => s.participantId === "p5")!.items.find((i) => i.slot === "TOP")!;
    expect(kidTop.variantId).toBe("k-top-1-8Y");

    // Harmony score should be high for coordinated palette
    const harmonyInput: SquadHarmonyParticipantInput[] = styled.map((s) => {
      const p = participants.find((x) => x.id === s.participantId)!;
      return {
        participantId: p.id,
        displayName: p.displayName,
        roleLabel: p.displayName,
        audience: p.audience,
        budgetPaise: p.budgetPaise,
        items: s.items.map((it) => {
          const prod = catalog.find((c) => c.id === it.productId)!;
          return {
            slot: it.slot,
            productId: prod.id,
            productName: prod.name,
            brand: prod.brand,
            category: prod.category,
            colorFamily: prod.colorFamily,
            primaryColor: prod.primaryColor,
            pattern: prod.pattern,
            formality: prod.formality,
            pricePaise: prod.pricePaise,
          };
        }),
      };
    });

    const report = scoreGroupHarmony(harmonyInput, palette);
    expect(report.overallScore).toBeGreaterThanOrEqual(80);
    expect(report.duplicateOutfitCount).toBe(0);
  });

  it("drops harmony score when duplicate outfits and off-palette clashes are introduced", () => {
    const clean = scoreGroupHarmony(
      [
        {
          participantId: "p1",
          displayName: "Dad",
          roleLabel: "Dad",
          audience: "MEN",
          budgetPaise: 600_000,
          items: [
            { slot: "TOP", productId: "m-top-1", productName: "Maroon Sherwani", brand: "IndiLoom", category: "TOP", colorFamily: "PINK_MAROON", primaryColor: "Maroon", pattern: "EMBROIDERED", formality: "FESTIVE", pricePaise: 300_000 },
            { slot: "BOTTOM", productId: "m-bot-1", productName: "Cream Churidar", brand: "IndiLoom", category: "BOTTOM", colorFamily: "WHITE_CREAM", primaryColor: "Cream", pattern: "SOLID", formality: "FESTIVE", pricePaise: 90_000 },
            { slot: "THIRD", productId: "m-shoe-1", productName: "Gold Juttis", brand: "IndiLoom", category: "FOOTWEAR", colorFamily: "FESTIVE_GOLD", primaryColor: "Gold", pattern: "EMBROIDERED", formality: "FESTIVE", pricePaise: 110_000 },
          ],
        },
        {
          participantId: "p2",
          displayName: "Brother",
          roleLabel: "Brother",
          audience: "MEN",
          budgetPaise: 600_000,
          items: [
            { slot: "TOP", productId: "m-top-2", productName: "Ivory Kurta", brand: "IndiLoom", category: "TOP", colorFamily: "WHITE_CREAM", primaryColor: "Ivory", pattern: "SOLID", formality: "FESTIVE", pricePaise: 180_000 },
            { slot: "BOTTOM", productId: "m-bot-1", productName: "Cream Churidar", brand: "IndiLoom", category: "BOTTOM", colorFamily: "WHITE_CREAM", primaryColor: "Cream", pattern: "SOLID", formality: "FESTIVE", pricePaise: 90_000 },
            { slot: "THIRD", productId: "m-shoe-1", productName: "Gold Juttis", brand: "IndiLoom", category: "FOOTWEAR", colorFamily: "FESTIVE_GOLD", primaryColor: "Gold", pattern: "EMBROIDERED", formality: "FESTIVE", pricePaise: 110_000 },
          ],
        },
      ],
      palette,
    );

    const clashingDup = scoreGroupHarmony(
      [
        {
          participantId: "p1",
          displayName: "Dad",
          roleLabel: "Dad",
          audience: "MEN",
          budgetPaise: 600_000,
          items: [
            { slot: "TOP", productId: "m-top-clash", productName: "Olive Casual Top", brand: "IndiLoom", category: "TOP", colorFamily: "GREEN_OLIVE", primaryColor: "Olive", pattern: "SOLID", formality: "CASUAL", pricePaise: 90_000 },
            { slot: "BOTTOM", productId: "w-bot-1", productName: "Gold Skirt", brand: "IndiLoom", category: "BOTTOM", colorFamily: "FESTIVE_GOLD", primaryColor: "Gold", pattern: "SOLID", formality: "FESTIVE", pricePaise: 140_000 },
            { slot: "THIRD", productId: "m-top-1", productName: "Maroon Sherwani", brand: "IndiLoom", category: "ACCESSORY", colorFamily: "PINK_MAROON", primaryColor: "Maroon", pattern: "EMBROIDERED", formality: "FESTIVE", pricePaise: 300_000 },
          ],
        },
        {
          participantId: "p2",
          displayName: "Brother",
          roleLabel: "Brother",
          audience: "MEN",
          budgetPaise: 600_000,
          items: [
            { slot: "TOP", productId: "m-top-clash", productName: "Olive Casual Top", brand: "IndiLoom", category: "TOP", colorFamily: "GREEN_OLIVE", primaryColor: "Olive", pattern: "SOLID", formality: "CASUAL", pricePaise: 90_000 },
            { slot: "BOTTOM", productId: "w-bot-1", productName: "Gold Skirt", brand: "IndiLoom", category: "BOTTOM", colorFamily: "FESTIVE_GOLD", primaryColor: "Gold", pattern: "SOLID", formality: "FESTIVE", pricePaise: 140_000 },
            { slot: "THIRD", productId: "m-top-1", productName: "Maroon Sherwani", brand: "IndiLoom", category: "ACCESSORY", colorFamily: "PINK_MAROON", primaryColor: "Maroon", pattern: "EMBROIDERED", formality: "FESTIVE", pricePaise: 300_000 },
          ],
        },
      ],
      palette,
    );

    expect(clashingDup.overallScore).toBeLessThan(clean.overallScore);
    expect(clashingDup.duplicateOutfitCount).toBe(1);
    expect(clashingDup.suggestions.length).toBeGreaterThan(0);
  });

  it("handles empty lobby honestly without fake scores", () => {
    const empty = scoreGroupHarmony([], palette);
    expect(empty.overallScore).toBe(0);
    expect(empty.label).toBe("Waiting for Outfits");
  });
});
