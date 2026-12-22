"use client";

import * as React from "react";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";
import type { ProductSummaryDTO } from "@/types";
import {
  TRYON_CATEGORY_CAPABILITIES,
  TRYON_SLOT_ORDER,
  computeSelectedOutfitTotalPaise,
  type TryOnSelectionMap,
  type TryOnSlotCategory,
} from "@/lib/fitvision-tryon-capabilities";
import { formatINR } from "@/lib/currency";
import { ProductImage } from "@/components/product-image";
import { Badge } from "@/components/ui/badge";
import { Label, SelectNative } from "@/components/ui/fields";
import { cn } from "@/lib/utils";

interface TryOnOutfitSelectorProps {
  productsByCategory: Record<TryOnSlotCategory, ProductSummaryDTO[]>;
  selections: TryOnSelectionMap;
  topSpaceId: string;
  outfitSpaceId: string;
  onSelect: (category: TryOnSlotCategory, productId: string) => void;
}

export function TryOnOutfitSelector({
  productsByCategory,
  selections,
  topSpaceId,
  outfitSpaceId,
  onSelect,
}: TryOnOutfitSelectorProps) {
  const selectedProducts = TRYON_SLOT_ORDER.map((category) => {
    const list = productsByCategory[category];
    const id = selections[category];
    return list.find((p) => p.id === id) ?? null;
  });

  const totalPaise = computeSelectedOutfitTotalPaise(selectedProducts);
  const selectedCount = selectedProducts.filter(Boolean).length;

  return (
    <div className="space-y-3">
      <div className="grid gap-3">
        {TRYON_SLOT_ORDER.map((category) => {
          const capability = TRYON_CATEGORY_CAPABILITIES[category];
          const options = productsByCategory[category];
          const selectedId = selections[category];
          const selectedProduct = options.find((p) => p.id === selectedId) ?? null;
          const selectId = `tryon-product-${category.toLowerCase()}`;

          return (
            <div
              key={category}
              className={cn(
                "rounded-xl border p-3 space-y-2.5 transition-colors",
                capability.supported
                  ? "border-[var(--ft-border-strong)] bg-white"
                  : "border-[var(--ft-border)] bg-[var(--ft-bg)]",
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Label htmlFor={selectId} className="text-xs font-bold tracking-wide text-[var(--ft-ink)]">
                    {capability.label}
                  </Label>
                  <span className="text-[11px] text-[var(--ft-ink-subtle)]">
                    {capability.subtitle}
                  </span>
                </div>
                <Badge tone={capability.supported ? "success" : "warning"}>
                  {capability.supported ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : (
                    <AlertCircle className="h-3 w-3" />
                  )}
                  {capability.badgeLabel}
                </Badge>
              </div>

              {selectedProduct ? (
                <div className="flex items-center gap-3 rounded-lg border border-[var(--ft-border)] bg-white p-2.5">
                  <ProductImage
                    src={selectedProduct.images[0] ?? "/products/placeholder.svg"}
                    alt={selectedProduct.imageAlt}
                    className="h-16 w-14 shrink-0 rounded-md border border-[var(--ft-border)] bg-[var(--ft-bg)]"
                  />
                  <div className="min-w-0 flex-1 space-y-0.5 text-xs">
                    <p className="font-semibold text-[var(--ft-ink)] truncate">
                      {selectedProduct.name}
                    </p>
                    <p className="text-[11px] text-[var(--ft-ink-muted)] truncate">
                      {selectedProduct.brand} · {selectedProduct.primaryColor}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <span className="font-bold text-[var(--ft-ink)]">
                        {formatINR(selectedProduct.pricePaise)}
                      </span>
                      {!selectedProduct.inStock ? (
                        <span className="text-[10px] font-medium text-[var(--ft-danger)]">
                          Out of stock
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-[var(--ft-border-strong)] bg-white px-3 py-4 text-center text-xs text-[var(--ft-ink-subtle)]">
                  No active {capability.label.toLowerCase()} products available in catalogue.
                </div>
              )}

              <SelectNative
                id={selectId}
                aria-label={`Select ${capability.label}`}
                value={selectedId}
                disabled={options.length === 0}
                onChange={(e) => onSelect(category, e.target.value)}
              >
                {options.length === 0 ? (
                  <option value="">No products available</option>
                ) : (
                  options.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name} ({product.brand}) — {formatINR(product.pricePaise)}
                    </option>
                  ))
                )}
              </SelectNative>

              <p className="flex items-start gap-1.5 text-[11px] leading-snug text-[var(--ft-ink-subtle)]">
                <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <span>
                  {category === "TOP"
                    ? `Free ${topSpaceId} (single TOP) or ${outfitSpaceId} (full outfit).`
                    : `Free ${outfitSpaceId} (FastFit-MR-1024) multi-reference ZeroGPU Space.`}
                </span>
              </p>
            </div>
          );
        })}
      </div>

      {/* Selected outfit summary bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--ft-border)] bg-[var(--ft-surface-muted)] px-3 py-2 text-xs">
        <div className="space-y-0.5">
          <p className="font-semibold text-[var(--ft-ink)]">
            Selected Outfit ({selectedCount}/3 items)
          </p>
          <p className="text-[11px] text-[var(--ft-ink-muted)]">
            Full outfit uses {outfitSpaceId} (FastFit-MR-1024) in a single pass · TOP-only option preserves {topSpaceId}.
          </p>
        </div>
        <p className="font-bold text-[var(--ft-ink)] shrink-0">
          {formatINR(totalPaise)}
        </p>
      </div>
    </div>
  );
}
