"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw, BarChart3 } from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { formatDateTimeShort, formatINR } from "@/lib/currency";
import {
  AUDIENCE_LABELS,
  AUDIENCES,
  CATEGORY_LABELS,
  FIT_OUTCOME_LABELS,
  OCCASION_LABELS,
  RETURN_REASON_LABELS,
} from "@/lib/constants";
import type { Audience, InsightsDTO } from "@/types";
import { ProductImage } from "@/components/product-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/empty-state";

function formatPct(share: number | null): string {
  if (share === null) return "Not enough feedback";
  return `${Math.round(share * 100)}%`;
}

export function InsightsClient({ initialData }: { initialData: InsightsDTO }) {
  const [includeDemoData, setIncludeDemoData] = React.useState(initialData.includeDemoData);
  const [audienceFilter, setAudienceFilter] = React.useState<Audience | "ALL">("ALL");

  const insightsQuery = useQuery({
    queryKey: ["insights", includeDemoData, audienceFilter],
    queryFn: () => {
      const qs = new URLSearchParams({ includeDemoData: String(includeDemoData) });
      if (audienceFilter !== "ALL") qs.set("audience", audienceFilter);
      return apiRequest<InsightsDTO>(`/api/insights?${qs.toString()}`);
    },
    initialData:
      includeDemoData === initialData.includeDemoData && audienceFilter === "ALL"
        ? initialData
        : undefined,
    staleTime: 0,
    refetchOnMount: "always",
  });

  const data = insightsQuery.data;
  const maxCatIssues = Math.max(
    1,
    ...(data?.sizingIssuesByCategory.map((c) => c.totalIssues) ?? [1]),
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Badge tone="brand">Admin Only</Badge>
            <span className="text-xs text-[var(--ft-ink-subtle)]">
              Updated {data ? formatDateTimeShort(data.generatedAt) : "—"}
            </span>
          </div>
          <h1 className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ft-ink)] flex items-center gap-2">
            <BarChart3 className="h-6 w-6 text-[var(--ft-brand)]" />
            Store Insights
          </h1>
          <p className="mt-1 text-sm text-[var(--ft-ink-muted)]">
            Aggregated directly from PostgreSQL outfit saves and item-level fit feedback. No automated model retraining occurs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-lg border border-[var(--ft-border-strong)] bg-white p-0.5 text-xs">
            {(["ALL", ...AUDIENCES] as const).map((aud) => (
              <button
                key={aud}
                type="button"
                aria-pressed={audienceFilter === aud}
                onClick={() => setAudienceFilter(aud)}
                className={`rounded-md px-2.5 py-1.5 font-medium transition-colors cursor-pointer ${
                  audienceFilter === aud
                    ? "bg-[var(--ft-brand)] text-white"
                    : "text-[var(--ft-ink-muted)] hover:text-[var(--ft-ink)]"
                }`}
              >
                {aud === "ALL" ? "All" : AUDIENCE_LABELS[aud]}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 rounded-lg border border-[var(--ft-border-strong)] bg-white px-3 py-2 text-xs font-medium text-[var(--ft-ink)] cursor-pointer">
            <input
              type="checkbox"
              checked={includeDemoData}
              onChange={(e) => setIncludeDemoData(e.target.checked)}
              className="h-4 w-4 accent-[var(--ft-brand)]"
            />
            Include demo data
          </label>

          <Button
            variant="outline"
            size="sm"
            onClick={() => insightsQuery.refetch()}
            disabled={insightsQuery.isFetching}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${insightsQuery.isFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      {insightsQuery.isError ? (
        <ErrorBanner
          message={insightsQuery.error instanceof Error ? insightsQuery.error.message : "Could not load store insights."}
          onRetry={() => insightsQuery.refetch()}
        />
      ) : null}

      {data ? (
        <>
          {/* Summary cards */}
          <section aria-label="Summary metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="ft-card p-5">
              <p className="text-xs font-medium text-[var(--ft-ink-muted)]">Total Feedback</p>
              <p className="mt-1 text-2xl font-bold text-[var(--ft-ink)]">
                {data.summary.totalFeedbackResponses}
              </p>
              <p className="mt-1 text-[11px] text-[var(--ft-ink-subtle)]">
                {data.summary.triedOnFeedbackCount} tried-on · {data.summary.justRightCount} just right
              </p>
            </div>

            <div className="ft-card p-5">
              <p className="text-xs font-medium text-[var(--ft-ink-muted)]">Sizing Issues Reported</p>
              <p className="mt-1 text-2xl font-bold text-[var(--ft-ink)]">
                {data.summary.sizingIssueCount}
              </p>
              <p className="mt-1 text-[11px] text-[var(--ft-ink-subtle)]">
                Share of tried-on: <strong className="text-[var(--ft-ink)]">{formatPct(data.summary.sizingIssueShare)}</strong>
              </p>
            </div>

            <div className="ft-card p-5">
              <p className="text-xs font-medium text-[var(--ft-ink-muted)]">Return Intent (Feedback)</p>
              <p className="mt-1 text-2xl font-bold text-[var(--ft-ink)]">
                {data.summary.returnIntentCount}
              </p>
              <p className="mt-1 text-[11px] text-[var(--ft-ink-subtle)]">
                Share: <strong className="text-[var(--ft-ink)]">{formatPct(data.summary.returnIntentShare)}</strong> (not real returns)
              </p>
            </div>

            <div className="ft-card p-5">
              <p className="text-xs font-medium text-[var(--ft-ink-muted)]">Saved Outfits</p>
              <p className="mt-1 text-2xl font-bold text-[var(--ft-ink)]">
                {data.summary.totalSavedOutfits}
              </p>
              <p className="mt-1 text-[11px] text-[var(--ft-ink-subtle)]">
                {data.summary.totalOrders} total mock orders
              </p>
            </div>
          </section>

          <p className="text-[11px] text-[var(--ft-ink-subtle)] -mt-4">
            Metric definitions: <strong>Reported sizing-issue share</strong> = sizing issues (too tight/loose/short/long) ÷ tried-on feedback (excludes &ldquo;Not tried yet&rdquo;). <strong>Return intent</strong> reflects shopper survey responses, not actual return rates.
          </p>

          <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
            {/* Most saved outfits */}
            <section className="ft-card p-5 space-y-4">
              <h2 className="text-base font-bold text-[var(--ft-ink)]">Most-Saved Outfits</h2>
              {data.mostSavedOutfits.length === 0 ? (
                <p className="text-sm text-[var(--ft-ink-muted)]">No saved outfits match the current filter.</p>
              ) : (
                <ul className="divide-y divide-[var(--ft-border)]">
                  {data.mostSavedOutfits.map((outfit, idx) => (
                    <li key={outfit.id} className="py-3 flex items-center gap-3">
                      <span className="w-5 text-xs font-bold text-[var(--ft-ink-subtle)]">
                        #{idx + 1}
                      </span>
                      <ProductImage
                        src={outfit.thumbnail}
                        alt={outfit.title}
                        className="h-14 w-12 rounded-md shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-semibold text-[var(--ft-ink)] truncate">
                            {outfit.title}
                          </span>
                          {outfit.isSeedData ? <Badge tone="warning">Demo</Badge> : null}
                          <Badge tone="brand">{AUDIENCE_LABELS[outfit.audience]}</Badge>
                        </div>
                        <p className="text-xs text-[var(--ft-ink-muted)]">
                          {OCCASION_LABELS[outfit.occasion]} · {formatINR(outfit.totalPricePaise)}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold text-[var(--ft-brand)]">{outfit.saveCount}</p>
                        <p className="text-[10px] text-[var(--ft-ink-subtle)]">
                          distinct save{outfit.saveCount === 1 ? "" : "s"}
                        </p>
                        {outfit.sharingEnabled && outfit.shareToken ? (
                          <Link
                            href={`/looks/${outfit.shareToken}`}
                            className="text-[11px] font-medium text-[var(--ft-ink-muted)] underline"
                          >
                            View
                          </Link>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Sizing issues by audience */}
            <section className="ft-card p-5 space-y-4">
              <h2 className="text-base font-bold text-[var(--ft-ink)]">Sizing Issues by Section</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {data.sizingIssuesByAudience.map((aud) => (
                  <div key={aud.audience} className="rounded-lg border border-[var(--ft-border)] bg-[var(--ft-bg)] p-3 text-xs">
                    <p className="font-bold text-[var(--ft-ink)]">{AUDIENCE_LABELS[aud.audience]}</p>
                    <p className="mt-1 text-lg font-bold text-[var(--ft-brand)]">{aud.totalIssues}</p>
                    <p className="text-[11px] text-[var(--ft-ink-muted)]">
                      {aud.totalResponses} resp · {aud.wouldReturnCount} return
                    </p>
                    <p className="mt-1 text-[10px] text-[var(--ft-ink-subtle)]">
                      T:{aud.tooTight} L:{aud.tooLoose} S:{aud.tooShort} Lg:{aud.tooLong}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* Category sizing issues horizontal bars */}
            <section className="ft-card p-5 space-y-4">
              <h2 className="text-base font-bold text-[var(--ft-ink)]">Sizing Issues by Category</h2>
              <div className="space-y-3">
                {data.sizingIssuesByCategory.map((cat) => (
                  <div key={cat.category} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-[var(--ft-ink)]">
                        {CATEGORY_LABELS[cat.category]}
                      </span>
                      <span className="text-[var(--ft-ink-muted)]">
                        {cat.totalIssues} issue{cat.totalIssues === 1 ? "" : "s"} ({cat.totalResponses} responses)
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[var(--ft-surface-muted)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--ft-brand)] transition-all"
                        style={{
                          width: `${cat.totalIssues > 0 ? Math.max(6, (cat.totalIssues / maxCatIssues) * 100) : 0}%`,
                        }}
                      />
                    </div>
                    <p className="text-[11px] text-[var(--ft-ink-subtle)]">
                      Tight: {cat.tooTight} · Loose: {cat.tooLoose} · Short: {cat.tooShort} · Long: {cat.tooLong}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Size Chart Intelligence Alerts (Admin Only) */}
          <section className="ft-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[var(--ft-ink)]">
                  Size Chart Intelligence Alerts
                </h2>
                <p className="text-xs text-[var(--ft-ink-muted)] mt-0.5">
                  Flags products where ≥50% of tried-on feedback for a size (min 3 responses) reports Too Tight, Too Loose, or sizing issues.
                </p>
              </div>
              <Badge tone={(data.sizeChartAlerts?.length ?? 0) > 0 ? "warning" : "success"}>
                {(data.sizeChartAlerts?.length ?? 0)} flagged
              </Badge>
            </div>

            {!data.sizeChartAlerts || data.sizeChartAlerts.length === 0 ? (
              <p className="text-sm text-[var(--ft-ink-muted)]">
                No products currently meet the minimum sample threshold for a size-chart review alert.
              </p>
            ) : (
              <div className="space-y-4">
                {data.sizeChartAlerts.map((alert) => (
                  <div
                    key={alert.productId}
                    className="rounded-xl border border-[#fed7aa] bg-[var(--ft-warning-soft)]/50 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/products/${alert.productSlug}`}
                            className="text-sm font-bold text-[var(--ft-ink)] hover:text-[var(--ft-brand)]"
                          >
                            {alert.productName}
                          </Link>
                          <Badge tone={alert.severity === "high" ? "danger" : "warning"}>
                            {alert.severity === "high" ? "High Priority Review" : "Review Suggested"}
                          </Badge>
                        </div>
                        <p className="text-xs text-[var(--ft-ink-muted)] mt-0.5">
                          {alert.brand} · {CATEGORY_LABELS[alert.category]} · {alert.totalTriedOn} tried-on responses
                        </p>
                      </div>
                    </div>

                    <p className="text-xs font-medium text-[var(--ft-ink)]">
                      {alert.summaryReason}
                    </p>

                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[var(--ft-border)] text-[var(--ft-ink-subtle)]">
                            <th scope="col" className="py-1.5 pr-3 font-semibold">Size</th>
                            <th scope="col" className="py-1.5 px-2 font-semibold text-right">n (tried)</th>
                            <th scope="col" className="py-1.5 px-2 font-semibold text-right">Tight</th>
                            <th scope="col" className="py-1.5 px-2 font-semibold text-right">Loose</th>
                            <th scope="col" className="py-1.5 px-2 font-semibold text-right">Just Right</th>
                            <th scope="col" className="py-1.5 pl-2 font-semibold">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {alert.allSizes.map((s) => (
                            <tr key={s.sizeLabel} className="border-b border-[var(--ft-border)] last:border-0">
                              <td className="py-1.5 pr-3 font-semibold">{s.sizeLabel}</td>
                              <td className="py-1.5 px-2 text-right">{s.triedOnCount}</td>
                              <td className="py-1.5 px-2 text-right">
                                {s.tooTight} ({s.tooTightPct ?? 0}%)
                              </td>
                              <td className="py-1.5 px-2 text-right">
                                {s.tooLoose} ({s.tooLoosePct ?? 0}%)
                              </td>
                              <td className="py-1.5 px-2 text-right">
                                {s.justRight} ({s.justRightPct ?? 0}%)
                              </td>
                              <td className="py-1.5 pl-2">
                                {s.needsReview ? (
                                  <Badge tone="danger">Needs review</Badge>
                                ) : !s.hasSufficientData ? (
                                  <Badge tone="neutral">Low sample</Badge>
                                ) : (
                                  <Badge tone="success">OK</Badge>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Product-level sizing issues table */}
          <section className="ft-card p-5 space-y-4">
            <h2 className="text-base font-bold text-[var(--ft-ink)]">Top Sizing Issues by Product</h2>
            {data.sizingIssuesByProduct.length === 0 ? (
              <p className="text-sm text-[var(--ft-ink-muted)]">Not enough feedback yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--ft-border)] text-[var(--ft-ink-subtle)]">
                      <th scope="col" className="py-2 pr-4 font-semibold">Product</th>
                      <th scope="col" className="py-2 px-2 font-semibold">Category</th>
                      <th scope="col" className="py-2 px-2 font-semibold text-right">Responses</th>
                      <th scope="col" className="py-2 px-2 font-semibold text-right">Tight</th>
                      <th scope="col" className="py-2 px-2 font-semibold text-right">Loose</th>
                      <th scope="col" className="py-2 px-2 font-semibold text-right">Short</th>
                      <th scope="col" className="py-2 px-2 font-semibold text-right">Long</th>
                      <th scope="col" className="py-2 pl-2 font-semibold text-right">Would Return</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.sizingIssuesByProduct.map((p) => (
                      <tr key={p.productId} className="border-b border-[var(--ft-border)] last:border-0">
                        <td className="py-2.5 pr-4">
                          <Link
                            href={`/products/${p.productSlug}`}
                            className="font-semibold text-[var(--ft-ink)] hover:text-[var(--ft-brand)]"
                          >
                            {p.productName}
                          </Link>
                          <span className="block text-[10px] text-[var(--ft-ink-subtle)]">{p.brand}</span>
                        </td>
                        <td className="py-2.5 px-2">{CATEGORY_LABELS[p.category]}</td>
                        <td className="py-2.5 px-2 text-right font-semibold">{p.totalResponses}</td>
                        <td className="py-2.5 px-2 text-right">{p.tooTight}</td>
                        <td className="py-2.5 px-2 text-right">{p.tooLoose}</td>
                        <td className="py-2.5 px-2 text-right">{p.tooShort}</td>
                        <td className="py-2.5 px-2 text-right">{p.tooLong}</td>
                        <td className="py-2.5 pl-2 text-right">{p.wouldReturnCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Recent feedback feed (no personal info) */}
          <section className="ft-card p-5 space-y-4">
            <h2 className="text-base font-bold text-[var(--ft-ink)]">Recent Feedback</h2>
            {data.recentFeedback.length === 0 ? (
              <p className="text-sm text-[var(--ft-ink-muted)]">No fit feedback recorded for this filter yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--ft-border)] text-[var(--ft-ink-subtle)]">
                      <th scope="col" className="py-2 pr-4 font-semibold">Product</th>
                      <th scope="col" className="py-2 px-2 font-semibold">Size</th>
                      <th scope="col" className="py-2 px-2 font-semibold">Outcome</th>
                      <th scope="col" className="py-2 px-2 font-semibold">Return Reason</th>
                      <th scope="col" className="py-2 px-2 font-semibold">Source</th>
                      <th scope="col" className="py-2 pl-2 font-semibold">Submitted</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentFeedback.map((fb) => (
                      <tr key={fb.id} className="border-b border-[var(--ft-border)] last:border-0">
                        <td className="py-2.5 pr-4">
                          <Link
                            href={`/products/${fb.productSlug}`}
                            className="font-semibold text-[var(--ft-ink)] hover:text-[var(--ft-brand)]"
                          >
                            {fb.productName}
                          </Link>
                          {fb.comment ? (
                            <span className="block text-[11px] text-[var(--ft-ink-muted)] max-w-xs truncate">
                              &ldquo;{fb.comment}&rdquo;
                            </span>
                          ) : null}
                        </td>
                        <td className="py-2.5 px-2 font-semibold">{fb.purchasedSize}</td>
                        <td className="py-2.5 px-2">
                          <Badge
                            tone={
                              fb.fitOutcome === "JUST_RIGHT"
                                ? "success"
                                : fb.fitOutcome === "NOT_TRIED"
                                  ? "neutral"
                                  : "warning"
                            }
                          >
                            {FIT_OUTCOME_LABELS[fb.fitOutcome]}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-2">
                          {fb.wouldReturn && fb.returnReason
                            ? RETURN_REASON_LABELS[fb.returnReason]
                            : "—"}
                        </td>
                        <td className="py-2.5 px-2">
                          <Badge tone={fb.isSeedData ? "warning" : "brand"}>
                            {fb.isSeedData ? "Demo" : "Live"}
                          </Badge>
                        </td>
                        <td className="py-2.5 pl-2 text-[var(--ft-ink-muted)] whitespace-nowrap">
                          {formatDateTimeShort(fb.submittedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
