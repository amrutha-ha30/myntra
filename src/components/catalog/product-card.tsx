"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { ProductImage } from "@/components/product-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/providers";
import { formatINR } from "@/lib/currency";
import { AUDIENCE_LABELS, OCCASION_LABELS } from "@/lib/constants";
import { setDraftSlotProduct } from "@/lib/draft-storage";
import type { OutfitSlot, ProductSummaryDTO, ThirdSlotType } from "@/types";

export function ProductCard({ product }: { product: ProductSummaryDTO }) {
  const router = useRouter();
  const { notify } = useToast();

  const handleAddToLook = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const slot: OutfitSlot =
      product.category === "TOP"
        ? "TOP"
        : product.category === "BOTTOM"
          ? "BOTTOM"
          : "THIRD";
    const thirdSlotType: ThirdSlotType | undefined =
      product.category === "FOOTWEAR" || product.category === "ACCESSORY"
        ? product.category
        : undefined;

    const oneSizeVariant =
      product.category === "ACCESSORY"
        ? product.variants.find((v) => v.isActive && v.stockQuantity > 0)?.id ?? null
        : null;

    setDraftSlotProduct({
      slot,
      productId: product.id,
      selectedVariantId: oneSizeVariant,
      thirdSlotType,
      occasion: product.occasions[0],
    });

    notify({
      title: "Added to your look draft",
      description: `${product.name} placed in the ${slot.toLowerCase()} slot.`,
      tone: "success",
    });
    router.push("/builder");
  };

  return (
    <article className="ft-card group flex flex-col overflow-hidden transition-shadow hover:shadow-md">
      <Link href={`/products/${product.slug}`} className="block relative">
        <ProductImage
          src={product.images[0]}
          alt={product.imageAlt}
          className="aspect-[5/6] w-full"
          imgClassName="transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1">
          <Badge tone="brand" className="bg-white/95 text-[var(--ft-brand)] backdrop-blur-sm">
            {AUDIENCE_LABELS[product.audience]}
          </Badge>
          {product.occasions[0] ? (
            <Badge tone="neutral" className="bg-white/95 backdrop-blur-sm">
              {OCCASION_LABELS[product.occasions[0]]}
            </Badge>
          ) : null}
          {!product.inStock ? (
            <Badge tone="danger" className="bg-white/95">
              Out of stock
            </Badge>
          ) : null}
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-3.5">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ft-ink-subtle)]">
          {product.brand}
        </p>
        <Link
          href={`/products/${product.slug}`}
          className="mt-0.5 line-clamp-2 text-sm font-semibold text-[var(--ft-ink)] hover:text-[var(--ft-brand)]"
        >
          {product.name}
        </Link>

        <div className="mt-1.5 flex items-baseline gap-2">
          <span className="text-sm font-bold text-[var(--ft-ink)]">
            {formatINR(product.pricePaise)}
          </span>
          {product.compareAtPricePaise && product.compareAtPricePaise > product.pricePaise ? (
            <span className="text-xs text-[var(--ft-ink-subtle)] line-through">
              {formatINR(product.compareAtPricePaise)}
            </span>
          ) : null}
        </div>

        <p className="mt-1.5 text-xs text-[var(--ft-ink-muted)] truncate">
          {product.inStock
            ? `Sizes: ${product.availableSizes.map((s) => (s === "ONE_SIZE" ? "One Size" : s)).join(", ")}`
            : "Currently unavailable"}
        </p>

        <div className="mt-auto pt-3 flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            onClick={handleAddToLook}
          >
            <Plus className="h-3.5 w-3.5" />
            Add to look
          </Button>
        </div>
      </div>
    </article>
  );
}
