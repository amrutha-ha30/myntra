"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Layers, ShoppingBag, ArrowLeft } from "lucide-react";
import { apiRequest, ApiClientError } from "@/lib/api-client";
import { setDraftSlotProduct } from "@/lib/draft-storage";
import { formatINR } from "@/lib/currency";
import {
  AUDIENCE_LABELS,
  CATEGORY_LABELS,
  FORMALITY_LABELS,
  OCCASION_LABELS,
  PATTERN_LABELS,
  STRETCH_LABELS,
} from "@/lib/constants";
import type {
  FitProfileDTO,
  OutfitSlot,
  ProductDetailDTO,
  ThirdSlotType,
} from "@/types";
import type { ProductFitLearningDTO } from "@/server/domain/fit-learning";
import { ProductImage } from "@/components/product-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FitAdvisorPanel } from "@/components/fit/fit-advisor-panel";
import { useToast } from "@/components/providers";

interface ProductDetailClientProps {
  product: ProductDetailDTO;
  initialFitProfile: FitProfileDTO | null;
  isAuthenticated: boolean;
  fitLearning?: ProductFitLearningDTO | null;
}

export function ProductDetailClient({
  product,
  initialFitProfile,
  isAuthenticated,
  fitLearning,
}: ProductDetailClientProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { notify } = useToast();

  // Never preselect an arbitrary apparel size! Only ONE_SIZE accessory auto-selects.
  const defaultOneSize =
    product.category === "ACCESSORY"
      ? product.variants.find((v) => v.isActive && v.stockQuantity > 0)?.id ?? null
      : null;

  const [selectedVariantId, setSelectedVariantId] = React.useState<string | null>(defaultOneSize);
  const [sizeError, setSizeError] = React.useState<string | null>(null);
  const [addingToCart, setAddingToCart] = React.useState(false);

  const selectedVariant = product.variants.find((v) => v.id === selectedVariantId) ?? null;

  const handleAddToLook = () => {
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

    setDraftSlotProduct({
      slot,
      productId: product.id,
      selectedVariantId: selectedVariantId,
      thirdSlotType,
      occasion: product.occasions[0],
    });
    notify({
      title: "Added to outfit builder",
      description: `${product.name} placed in the ${slot.toLowerCase()} slot.`,
      tone: "success",
    });
    router.push("/builder");
  };

  const handleAddToCart = async () => {
    setSizeError(null);
    if (!selectedVariant) {
      setSizeError("Please select an available size before adding to cart.");
      return;
    }
    if (!isAuthenticated) {
      notify({
        title: "Sign in to save your cart",
        description: "Your bag is persisted to your account across devices.",
        tone: "info",
      });
      router.push(`/sign-in?next=${encodeURIComponent(`/products/${product.slug}`)}`);
      return;
    }

    setAddingToCart(true);
    try {
      await apiRequest("/api/cart/items", {
        method: "POST",
        body: JSON.stringify({ variantId: selectedVariant.id, quantity: 1 }),
      });
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      await queryClient.invalidateQueries({ queryKey: ["cart"] });
      notify({
        title: "Added to cart",
        description: `${product.name} (${selectedVariant.sizeLabel === "ONE_SIZE" ? "One Size" : selectedVariant.sizeLabel})`,
        tone: "success",
      });
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        router.push(`/sign-in?next=${encodeURIComponent(`/products/${product.slug}`)}`);
        return;
      }
      setSizeError(err instanceof Error ? err.message : "Could not add item to cart.");
    } finally {
      setAddingToCart(false);
    }
  };

  return (
    <div className="space-y-8">
      <nav aria-label="Breadcrumb">
        <Link
          href={`/catalog?audience=${product.audience}`}
          className="inline-flex items-center gap-1.5 py-1 text-sm font-medium text-[var(--ft-ink-muted)] hover:text-[var(--ft-brand)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to {AUDIENCE_LABELS[product.audience]} Catalog
        </Link>
      </nav>

      <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-start">
        <div className="ft-card overflow-hidden">
          <ProductImage
            src={product.images[0]}
            alt={product.imageAlt}
            className="aspect-[5/6] w-full"
          />
        </div>

        <div className="space-y-6">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-bold uppercase tracking-widest text-[var(--ft-brand)]">
                {product.brand}
              </p>
              <Badge tone="brand">{AUDIENCE_LABELS[product.audience]}</Badge>
              <Badge tone="neutral">{CATEGORY_LABELS[product.category]}</Badge>
              {product.occasions.map((occ) => (
                <Badge key={occ} tone="neutral">{OCCASION_LABELS[occ]}</Badge>
              ))}
            </div>

            <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ft-ink)]">
              {product.name}
            </h1>

            <div className="mt-3 flex items-baseline gap-3">
              <span className="text-2xl font-bold text-[var(--ft-ink)]">
                {formatINR(product.pricePaise)}
              </span>
              {product.compareAtPricePaise && product.compareAtPricePaise > product.pricePaise ? (
                <span className="text-base text-[var(--ft-ink-subtle)] line-through">
                  {formatINR(product.compareAtPricePaise)}
                </span>
              ) : null}
            </div>

            <p className="mt-3 text-sm text-[var(--ft-ink-muted)] leading-relaxed">
              {product.description}
            </p>
          </div>

          {/* Product metadata tags */}
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl border border-[var(--ft-border)] bg-white p-4 text-xs">
            <div>
              <dt className="text-[var(--ft-ink-subtle)]">Color</dt>
              <dd className="font-semibold text-[var(--ft-ink)] mt-0.5">{product.primaryColor}</dd>
            </div>
            <div>
              <dt className="text-[var(--ft-ink-subtle)]">Pattern</dt>
              <dd className="font-semibold text-[var(--ft-ink)] mt-0.5">{PATTERN_LABELS[product.pattern]}</dd>
            </div>
            <div>
              <dt className="text-[var(--ft-ink-subtle)]">Formality</dt>
              <dd className="font-semibold text-[var(--ft-ink)] mt-0.5">{FORMALITY_LABELS[product.formality]}</dd>
            </div>
            <div>
              <dt className="text-[var(--ft-ink-subtle)]">Fabric / Stretch</dt>
              <dd className="font-semibold text-[var(--ft-ink)] mt-0.5">
                {product.fabric} · {STRETCH_LABELS[product.stretchLevel]}
              </dd>
            </div>
          </dl>

          {/* Size selector */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--ft-ink)]">
                Select Size {product.category === "FOOTWEAR" ? "(UK)" : ""}
              </p>
              {selectedVariant ? (
                <span className="text-xs text-[var(--ft-ink-muted)]">
                  {selectedVariant.stockQuantity <= 3
                    ? `Only ${selectedVariant.stockQuantity} left`
                    : `${selectedVariant.stockQuantity} in stock`}
                </span>
              ) : (
                <span className="text-xs text-[var(--ft-ink-subtle)]">Required before adding to cart</span>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {product.variants.map((v) => {
                const disabled = !v.isActive || v.stockQuantity <= 0;
                const active = selectedVariantId === v.id;
                const label = v.sizeLabel === "ONE_SIZE" ? "One Size" : product.category === "FOOTWEAR" ? `UK ${v.sizeLabel}` : v.sizeLabel;
                return (
                  <button
                    key={v.id}
                    type="button"
                    disabled={disabled}
                    aria-pressed={active}
                    onClick={() => {
                      setSelectedVariantId(v.id);
                      setSizeError(null);
                    }}
                    className={`relative min-w-[58px] rounded-lg border px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                      disabled
                        ? "border-[var(--ft-border)] bg-[var(--ft-surface-muted)] text-[var(--ft-ink-subtle)] line-through cursor-not-allowed opacity-70"
                        : active
                          ? "border-[var(--ft-brand)] bg-[var(--ft-brand-soft)] text-[var(--ft-brand)] cursor-pointer"
                          : "border-[var(--ft-border-strong)] bg-white text-[var(--ft-ink)] hover:border-[var(--ft-ink)] cursor-pointer"
                    }`}
                  >
                    {label}
                    {disabled ? (
                      <span className="block text-[10px] font-normal no-underline">Out</span>
                    ) : v.stockQuantity === 1 ? (
                      <span className="block text-[10px] font-medium text-[var(--ft-warning)]">1 left</span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {sizeError ? (
              <p role="alert" className="text-xs font-medium text-[var(--ft-danger)]">
                {sizeError}
              </p>
            ) : null}
          </div>

          {/* Primary actions */}
          <div className="flex flex-wrap gap-3">
            <Button size="lg" onClick={handleAddToCart} disabled={addingToCart || !product.inStock}>
              <ShoppingBag className="h-4 w-4" />
              {addingToCart ? "Adding..." : "Add to Cart"}
            </Button>
            <Button size="lg" variant="outline" onClick={handleAddToLook}>
              <Layers className="h-4 w-4" />
              Add to Look Builder
            </Button>
          </div>

          {/* Fit Advisor */}
          <FitAdvisorPanel
            productId={product.id}
            productName={product.name}
            category={product.category}
            audience={product.audience}
            initialProfile={initialFitProfile}
            onSelectRecommendedSize={(_sz, variantId) => {
              if (variantId) {
                setSelectedVariantId(variantId);
                setSizeError(null);
              }
            }}
          />

          {/* Visible Fit Learning — aggregated real customer feedback by size */}
          {fitLearning && fitLearning.bySize.length > 0 ? (
            <section className="ft-card p-5 space-y-3" aria-label="Customer fit feedback">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[var(--ft-ink)]">
                    Community Fit Learning
                  </h2>
                  <p className="text-[11px] text-[var(--ft-ink-muted)] mt-0.5">
                    Aggregated from verified order feedback (minimum {fitLearning.minSampleSize} tried-on responses per size before showing guidance).
                  </p>
                </div>
                <Badge tone="neutral">{fitLearning.totalTriedOn} tried-on</Badge>
              </div>

              {fitLearning.topGuidance ? (
                <div className="rounded-lg border border-[#fed7aa] bg-[var(--ft-warning-soft)] p-3 text-xs font-medium text-[var(--ft-ink)]">
                  {fitLearning.topGuidance}
                </div>
              ) : (
                <p className="text-xs text-[var(--ft-ink-muted)]">
                  Not enough feedback for any single size yet to show aggregated size-shift guidance.
                </p>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {fitLearning.bySize.map((row) => (
                  <div
                    key={row.sizeLabel}
                    className="rounded-lg border border-[var(--ft-border)] bg-[var(--ft-bg)] p-2.5 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[var(--ft-ink)]">
                        {product.category === "FOOTWEAR" ? `UK ${row.sizeLabel}` : row.sizeLabel}
                      </span>
                      <span className="text-[10px] text-[var(--ft-ink-subtle)]">
                        n={row.triedOnCount}
                      </span>
                    </div>
                    {row.hasSufficientData ? (
                      <div className="space-y-0.5 text-[11px] text-[var(--ft-ink-muted)]">
                        <p>Tight: {row.tooTightPct ?? 0}%</p>
                        <p>Just right: {row.justRightPct ?? 0}%</p>
                        <p>Loose: {row.tooLoosePct ?? 0}%</p>
                      </div>
                    ) : (
                      <p className="text-[10px] text-[var(--ft-ink-subtle)]">
                        Needs {Math.max(0, fitLearning.minSampleSize - row.triedOnCount)} more tried-on
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {/* Size Chart */}
          {product.sizeChart && product.sizeChart.rows.length > 0 && product.category !== "ACCESSORY" ? (
            <section className="ft-card p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[var(--ft-ink)]">
                    Size Chart · {product.sizeChart.name}
                  </h2>
                  <p className="text-[11px] text-[var(--ft-ink-muted)] mt-0.5">
                    {product.sizeChart.notes ?? "Garment measurements in centimeters."}
                  </p>
                </div>
                {product.sizeChart.isSyntheticDemo ? (
                  <Badge tone="warning">Demo chart</Badge>
                ) : null}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--ft-border)] text-[var(--ft-ink-subtle)]">
                      <th scope="col" className="py-2 pr-3 font-semibold">Size</th>
                      {product.category === "TOP" ? (
                        <>
                          <th scope="col" className="py-2 px-3 font-semibold">Garment Chest (cm)</th>
                          <th scope="col" className="py-2 px-3 font-semibold">Shoulder (cm)</th>
                          <th scope="col" className="py-2 pl-3 font-semibold">Length (cm)</th>
                        </>
                      ) : product.category === "BOTTOM" ? (
                        <>
                          <th scope="col" className="py-2 px-3 font-semibold">Garment Waist (cm)</th>
                          <th scope="col" className="py-2 px-3 font-semibold">Hip (cm)</th>
                          <th scope="col" className="py-2 pl-3 font-semibold">Inseam (cm)</th>
                        </>
                      ) : (
                        <>
                          <th scope="col" className="py-2 px-3 font-semibold">UK Size</th>
                          <th scope="col" className="py-2 pl-3 font-semibold">Ref. Foot Length (cm)</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {product.sizeChart.rows.map((row) => (
                      <tr key={row.id} className="border-b border-[var(--ft-border)] last:border-0">
                        <td className="py-2 pr-3 font-semibold text-[var(--ft-ink)]">
                          {product.category === "FOOTWEAR" ? `UK ${row.sizeLabel}` : row.sizeLabel}
                        </td>
                        {product.category === "TOP" ? (
                          <>
                            <td className="py-2 px-3">{row.garmentChestCm ?? "—"}</td>
                            <td className="py-2 px-3">{row.garmentShoulderCm ?? "—"}</td>
                            <td className="py-2 pl-3">{row.garmentLengthCm ?? "—"}</td>
                          </>
                        ) : product.category === "BOTTOM" ? (
                          <>
                            <td className="py-2 px-3">{row.garmentWaistCm ?? "—"}</td>
                            <td className="py-2 px-3">{row.garmentHipCm ?? "—"}</td>
                            <td className="py-2 pl-3">{row.garmentInseamCm ?? "—"}</td>
                          </>
                        ) : (
                          <>
                            <td className="py-2 px-3">{row.shoeSizeUk ?? row.sizeLabel}</td>
                            <td className="py-2 pl-3">{row.footLengthCm ?? "—"}</td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[11px] text-[var(--ft-ink-subtle)]">
                Garment measurements represent finished product dimensions, not body measurements.
              </p>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
