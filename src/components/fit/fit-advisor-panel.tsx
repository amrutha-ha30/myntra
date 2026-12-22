"use client";

import * as React from "react";
import { AlertTriangle, CheckCircle2, Info, Ruler } from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import type { Audience, FitProfileDTO, PreferredFit, ProductCategory } from "@/types";
import type { FitRecommendationResult } from "@/server/domain/fit-engine";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label, SelectNative } from "@/components/ui/fields";

interface FitAdvisorPanelProps {
  productId: string;
  productName: string;
  category: ProductCategory;
  audience?: Audience;
  initialProfile?: FitProfileDTO | null;
  onSelectRecommendedSize?: (sizeLabel: string, variantId: string | null) => void;
}

export function FitAdvisorPanel({
  productId,
  productName,
  category,
  audience,
  initialProfile,
  onSelectRecommendedSize,
}: FitAdvisorPanelProps) {
  const [heightCm, setHeightCm] = React.useState(
    initialProfile?.heightCm != null ? String(initialProfile.heightCm) : "",
  );
  const [weightKg, setWeightKg] = React.useState(
    initialProfile?.weightKg != null ? String(initialProfile.weightKg) : "",
  );
  const [preferredFit, setPreferredFit] = React.useState<PreferredFit>(
    initialProfile?.preferredFit ?? "REGULAR",
  );
  const [chestCm, setChestCm] = React.useState(
    initialProfile?.chestCm != null ? String(initialProfile.chestCm) : "",
  );
  const [waistCm, setWaistCm] = React.useState(
    initialProfile?.waistCm != null ? String(initialProfile.waistCm) : "",
  );
  const [hipCm, setHipCm] = React.useState(
    initialProfile?.hipCm != null ? String(initialProfile.hipCm) : "",
  );
  const [usualShoeSize, setUsualShoeSize] = React.useState(
    initialProfile?.usualShoeSize != null ? String(initialProfile.usualShoeSize) : "",
  );

  const [result, setResult] = React.useState<FitRecommendationResult | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [showNote, setShowNote] = React.useState(false);

  // Immediately clear stale recommendation whenever product or any input changes.
  const invalidate = () => {
    setResult(null);
    setError(null);
  };

  const activeResult = result?.productId === productId ? result : null;

  const toNum = (v: string) => (v.trim() === "" ? null : Number(v));

  const runEstimate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const rec = await apiRequest<FitRecommendationResult>("/api/fit/recommend", {
        method: "POST",
        body: JSON.stringify({
          productId,
          audience,
          heightCm: toNum(heightCm),
          weightKg: toNum(weightKg),
          preferredFit,
          chestCm: category === "TOP" ? toNum(chestCm) : null,
          waistCm: category === "BOTTOM" ? toNum(waistCm) : null,
          hipCm: category === "BOTTOM" ? toNum(hipCm) : null,
          usualShoeSize: category === "FOOTWEAR" ? toNum(usualShoeSize) : null,
        }),
      });
      setResult(rec);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not calculate fit estimate.");
    } finally {
      setLoading(false);
    }
  };

  // Auto-fetch clarity card for one-size accessories without fabricating percentages.
  React.useEffect(() => {
    if (category !== "ACCESSORY") return;
    let cancelled = false;
    apiRequest<FitRecommendationResult>("/api/fit/recommend", {
      method: "POST",
      body: JSON.stringify({ productId, preferredFit: "REGULAR" }),
    })
      .then((rec) => {
        if (!cancelled) setResult(rec);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load sizing info.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [productId, category]);

  return (
    <section
      aria-labelledby="fit-advisor-heading"
      className="ft-card p-5 space-y-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="fit-advisor-heading" className="text-base font-bold text-[var(--ft-ink)] flex items-center gap-2">
            <Ruler className="h-4 w-4 text-[var(--ft-brand)]" />
            Size &amp; Fit Advisor
          </h2>
          <p className="mt-0.5 text-xs text-[var(--ft-ink-muted)]">
            Product-specific estimate for <span className="font-medium text-[var(--ft-ink)]">{productName}</span>. Inputs are only saved when you update your Profile.
          </p>
        </div>
        <Badge tone="neutral">Deterministic</Badge>
      </div>

      {category !== "ACCESSORY" ? (
        <form onSubmit={runEstimate} className="space-y-3">
          {category === "FOOTWEAR" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label htmlFor="fit-shoe-uk">
                  {audience === "KIDS" ? "Child's Usual Shoe Size (Kids UK 1–5)" : "Usual Shoe Size (UK)"}
                </Label>
                <Input
                  id="fit-shoe-uk"
                  type="number"
                  step="0.5"
                  min={1}
                  max={14}
                  placeholder={audience === "KIDS" ? "e.g. 3" : audience === "WOMEN" ? "e.g. 5" : "e.g. 8"}
                  value={usualShoeSize}
                  onChange={(e) => {
                    setUsualShoeSize(e.target.value);
                    invalidate();
                  }}
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="fit-pref-shoe">Comfort Preference</Label>
                <SelectNative
                  id="fit-pref-shoe"
                  value={preferredFit}
                  onChange={(e) => {
                    setPreferredFit(e.target.value as PreferredFit);
                    invalidate();
                  }}
                  className="mt-1"
                >
                  <option value="SLIM">Snug</option>
                  <option value="REGULAR">Regular</option>
                  <option value="RELAXED">Relaxed (roomy)</option>
                </SelectNative>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <Label htmlFor="fit-height">Height (cm)</Label>
                  <Input
                    id="fit-height"
                    type="number"
                    min={120}
                    max={230}
                    placeholder="e.g. 175"
                    value={heightCm}
                    onChange={(e) => {
                      setHeightCm(e.target.value);
                      invalidate();
                    }}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor="fit-weight">Weight (kg)</Label>
                  <Input
                    id="fit-weight"
                    type="number"
                    min={30}
                    max={200}
                    placeholder="e.g. 70"
                    value={weightKg}
                    onChange={(e) => {
                      setWeightKg(e.target.value);
                      invalidate();
                    }}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor="fit-pref">Preferred Fit</Label>
                  <SelectNative
                    id="fit-pref"
                    value={preferredFit}
                    onChange={(e) => {
                      setPreferredFit(e.target.value as PreferredFit);
                      invalidate();
                    }}
                    className="mt-1"
                  >
                    <option value="SLIM">Slim</option>
                    <option value="REGULAR">Regular</option>
                    <option value="RELAXED">Relaxed</option>
                  </SelectNative>
                </div>
              </div>

              {category === "TOP" ? (
                <div className="max-w-xs">
                  <Label htmlFor="fit-chest">Chest (cm) — optional, sharper estimate</Label>
                  <Input
                    id="fit-chest"
                    type="number"
                    min={65}
                    max={160}
                    placeholder="e.g. 96"
                    value={chestCm}
                    onChange={(e) => {
                      setChestCm(e.target.value);
                      invalidate();
                    }}
                    className="mt-1"
                  />
                </div>
              ) : null}

              {category === "BOTTOM" ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md">
                  <div>
                    <Label htmlFor="fit-waist">Waist (cm) — optional</Label>
                    <Input
                      id="fit-waist"
                      type="number"
                      min={50}
                      max={150}
                      placeholder="e.g. 80"
                      value={waistCm}
                      onChange={(e) => {
                        setWaistCm(e.target.value);
                        invalidate();
                      }}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="fit-hip">Hip (cm) — optional</Label>
                    <Input
                      id="fit-hip"
                      type="number"
                      min={65}
                      max={165}
                      placeholder="e.g. 96"
                      value={hipCm}
                      onChange={(e) => {
                        setHipCm(e.target.value);
                        invalidate();
                      }}
                      className="mt-1"
                    />
                  </div>
                </div>
              ) : null}
            </>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button type="submit" size="sm" disabled={loading}>
              {loading ? "Checking fit..." : "Calculate Fit Estimate"}
            </Button>
            {initialProfile ? (
              <span className="text-[11px] text-[var(--ft-ink-subtle)]">
                Pre-filled from your saved fit profile.
              </span>
            ) : (
              <span className="text-[11px] text-[var(--ft-ink-subtle)]">
                Guest estimate — nothing is stored.
              </span>
            )}
          </div>
        </form>
      ) : null}

      {error ? (
        <div role="alert" className="rounded-lg border border-[#fecaca] bg-[var(--ft-danger-soft)] p-3 text-xs text-[var(--ft-danger)]">
          {error}
        </div>
      ) : null}

      {activeResult ? (
        <div
          aria-live="polite"
          className={`rounded-xl border p-4 space-y-2.5 ${
            activeResult.isOutOfStock || activeResult.isOutsideChartRange
              ? "border-[#fed7aa] bg-[var(--ft-warning-soft)]"
              : activeResult.recommendedSize
                ? "border-[#bbf7d0] bg-[var(--ft-success-soft)]"
                : "border-[var(--ft-border-strong)] bg-[var(--ft-bg)]"
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              {activeResult.isOutOfStock || activeResult.isOutsideChartRange ? (
                <AlertTriangle className="h-4 w-4 text-[var(--ft-warning)] mt-0.5 shrink-0" />
              ) : activeResult.recommendedSize ? (
                <CheckCircle2 className="h-4 w-4 text-[var(--ft-success)] mt-0.5 shrink-0" />
              ) : (
                <Info className="h-4 w-4 text-[var(--ft-ink-muted)] mt-0.5 shrink-0" />
              )}
              <div>
                <p className="text-sm font-bold text-[var(--ft-ink)]">{activeResult.headline}</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {activeResult.isRoughEstimate ? (
                    <Badge tone="warning">Rough estimate</Badge>
                  ) : activeResult.method === "MEASUREMENT_BASED" ? (
                    <Badge tone="success">Measurement-based</Badge>
                  ) : null}
                  {activeResult.isOutOfStock ? (
                    <Badge tone="danger">Recommended size out of stock</Badge>
                  ) : null}
                  {activeResult.adjacentAlternative ? (
                    <Badge tone="neutral">
                      Between {activeResult.recommendedSize} &amp; {activeResult.adjacentAlternative}
                    </Badge>
                  ) : null}
                </div>
              </div>
            </div>

            {activeResult.confidencePercent !== null ? (
              <div className="text-right">
                <p className="text-lg font-bold text-[var(--ft-ink)] leading-none">
                  {activeResult.confidencePercent}%
                </p>
                <button
                  type="button"
                  aria-expanded={showNote}
                  onClick={() => setShowNote((n) => !n)}
                  className="text-[11px] font-medium text-[var(--ft-ink-muted)] underline cursor-pointer py-0.5"
                >
                  Fit confidence
                </button>
              </div>
            ) : null}
          </div>

          <p className="text-xs text-[var(--ft-ink)] leading-relaxed">{activeResult.explanation}</p>

          {activeResult.confidencePercent !== null ? (
            <p className="text-[11px] text-[var(--ft-ink-muted)]">
              Estimated from your profile and this product&rsquo;s size chart.{" "}
              <span className="font-medium">({activeResult.disclaimer})</span>
            </p>
          ) : null}

          {showNote ? (
            <p className="rounded-md bg-white/80 p-2.5 text-[11px] text-[var(--ft-ink-muted)] border border-[var(--ft-border)]">
              {activeResult.confidenceNote} Height/weight-only estimates are capped at 55%. Measurement-based prototype estimates are capped at 85%.
            </p>
          ) : null}

          {activeResult.details.length > 0 ? (
            <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-[var(--ft-ink-muted)]">
              {activeResult.details.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          ) : null}

          {activeResult.missingInformation.length > 0 ? (
            <p className="text-[11px] text-[var(--ft-ink-muted)]">
              <span className="font-semibold">For a sharper estimate add:</span>{" "}
              {activeResult.missingInformation.join(", ")}
            </p>
          ) : null}

          {activeResult.recommendedSize && !activeResult.isOutOfStock && onSelectRecommendedSize ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                onSelectRecommendedSize(activeResult.recommendedSize!, activeResult.recommendedVariantId)
              }
            >
              Use Size {activeResult.recommendedSize === "ONE_SIZE" ? "One Size" : activeResult.recommendedSize}
            </Button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
