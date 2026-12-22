import type { Audience, FitOutcome, ProductCategory } from "@/types";

export const MIN_FIT_LEARNING_SAMPLE_SIZE = 3;
export const FIT_LEARNING_ISSUE_THRESHOLD = 0.5;
export const SIZE_CHART_REVIEW_ALERT_THRESHOLD = 0.5;

export interface RawFitFeedbackEntry {
  orderItemId: string;
  productId: string;
  productName: string;
  productSlug: string;
  brand: string;
  category: ProductCategory;
  audience?: Audience;
  sizeLabel: string;
  fitOutcome: FitOutcome;
  wouldReturn: boolean;
}

export interface SizeFeedbackSummary {
  sizeLabel: string;
  totalResponses: number;
  triedOnCount: number;
  justRight: number;
  tooTight: number;
  tooLoose: number;
  tooShort: number;
  tooLong: number;
  notTried: number;
  justRightPct: number | null;
  tooTightPct: number | null;
  tooLoosePct: number | null;
  tooShortPct: number | null;
  tooLongPct: number | null;
  issueShare: number | null;
  hasSufficientData: boolean;
  guidance: string | null;
  suggestedSize: string | null;
  needsReview: boolean;
  reviewReason: string | null;
}

export interface ProductFitLearningDTO {
  productId: string;
  minSampleSize: number;
  totalTriedOn: number;
  bySize: SizeFeedbackSummary[];
  topGuidance: string | null;
}

export interface SizeChartReviewAlertDTO {
  productId: string;
  productName: string;
  productSlug: string;
  brand: string;
  category: ProductCategory;
  audience?: Audience;
  totalTriedOn: number;
  flaggedSizes: Array<{
    sizeLabel: string;
    triedOnCount: number;
    tooTight: number;
    tooLoose: number;
    tooShort: number;
    tooLong: number;
    justRight: number;
    tooTightPct: number;
    tooLoosePct: number;
    issueShare: number;
    reason: string;
  }>;
  allSizes: SizeFeedbackSummary[];
  severity: "high" | "medium";
  summaryReason: string;
}

const SIZE_ORDER: Record<string, number> = {
  "4Y": -10,
  "6Y": -9,
  "8Y": -8,
  "10Y": -7,
  "12Y": -6,
  XS: 0,
  S: 1,
  M: 2,
  L: 3,
  XL: 4,
  XXL: 5,
  K1: 11,
  K2: 12,
  K3: 13,
  K4: 14,
  K5: 15,
  "3": 23,
  "4": 24,
  "5": 25,
  "6": 26,
  "7": 27,
  "8": 28,
  "9": 29,
  "10": 30,
  "11": 31,
  ONE_SIZE: 99,
};

function sortSizes(sizes: string[]): string[] {
  return [...sizes].sort((a, b) => {
    const oa = SIZE_ORDER[a] ?? 50;
    const ob = SIZE_ORDER[b] ?? 50;
    if (oa !== ob) return oa - ob;
    return a.localeCompare(b);
  });
}

function toPct(count: number, total: number): number | null {
  if (total <= 0) return null;
  return Math.round((count / total) * 100);
}

/**
 * Deduplicates by orderItemId so a single purchase can never be double-counted.
 */
function deduplicateByOrderItem(entries: readonly RawFitFeedbackEntry[]): RawFitFeedbackEntry[] {
  const seen = new Set<string>();
  const unique: RawFitFeedbackEntry[] = [];
  for (const entry of entries) {
    if (seen.has(entry.orderItemId)) continue;
    seen.add(entry.orderItemId);
    unique.push(entry);
  }
  return unique;
}

export function aggregateProductFitLearning(
  productId: string,
  entries: readonly RawFitFeedbackEntry[],
  availableOrderedSizes: readonly string[] = [],
  minSampleSize = MIN_FIT_LEARNING_SAMPLE_SIZE,
): ProductFitLearningDTO {
  const unique = deduplicateByOrderItem(
    entries.filter((e) => e.productId === productId),
  );

  const buckets = new Map<
    string,
    {
      totalResponses: number;
      triedOnCount: number;
      justRight: number;
      tooTight: number;
      tooLoose: number;
      tooShort: number;
      tooLong: number;
      notTried: number;
    }
  >();

  for (const e of unique) {
    let b = buckets.get(e.sizeLabel);
    if (!b) {
      b = {
        totalResponses: 0,
        triedOnCount: 0,
        justRight: 0,
        tooTight: 0,
        tooLoose: 0,
        tooShort: 0,
        tooLong: 0,
        notTried: 0,
      };
      buckets.set(e.sizeLabel, b);
    }

    b.totalResponses += 1;
    if (e.fitOutcome === "NOT_TRIED") {
      b.notTried += 1;
      continue;
    }

    b.triedOnCount += 1;
    switch (e.fitOutcome) {
      case "JUST_RIGHT":
        b.justRight += 1;
        break;
      case "TOO_TIGHT":
        b.tooTight += 1;
        break;
      case "TOO_LOOSE":
        b.tooLoose += 1;
        break;
      case "TOO_SHORT":
        b.tooShort += 1;
        break;
      case "TOO_LONG":
        b.tooLong += 1;
        break;
    }
  }

  const orderedSizes =
    availableOrderedSizes.length > 0
      ? [...availableOrderedSizes]
      : sortSizes(Array.from(buckets.keys()));

  const bySize: SizeFeedbackSummary[] = [];
  let totalTriedOn = 0;

  for (const [sizeLabel, b] of buckets.entries()) {
    totalTriedOn += b.triedOnCount;
    const hasSufficientData = b.triedOnCount >= minSampleSize;
    const tooTightPct = toPct(b.tooTight, b.triedOnCount);
    const tooLoosePct = toPct(b.tooLoose, b.triedOnCount);
    const tooShortPct = toPct(b.tooShort, b.triedOnCount);
    const tooLongPct = toPct(b.tooLong, b.triedOnCount);
    const justRightPct = toPct(b.justRight, b.triedOnCount);
    const issueCount = b.tooTight + b.tooLoose + b.tooShort + b.tooLong;
    const issueShare = b.triedOnCount > 0 ? issueCount / b.triedOnCount : null;

    const idx = orderedSizes.indexOf(sizeLabel);
    const nextSizeUp: string | null =
      idx >= 0 && idx + 1 < orderedSizes.length ? (orderedSizes[idx + 1] ?? null) : null;
    const nextSizeDown: string | null =
      idx > 0 ? (orderedSizes[idx - 1] ?? null) : null;

    let guidance: string | null = null;
    let suggestedSize: string | null = null;
    let needsReview = false;
    let reviewReason: string | null = null;

    if (hasSufficientData) {
      const tightRatio = b.tooTight / b.triedOnCount;
      const looseRatio = b.tooLoose / b.triedOnCount;

      if (tightRatio >= FIT_LEARNING_ISSUE_THRESHOLD) {
        suggestedSize = nextSizeUp;
        guidance = nextSizeUp
          ? `Most customers purchasing ${sizeLabel} reported a tight fit (${tooTightPct}%, n=${b.triedOnCount}). Consider ${nextSizeUp}.`
          : `Most customers purchasing ${sizeLabel} reported a tight fit (${tooTightPct}%, n=${b.triedOnCount}).`;
        needsReview = true;
        reviewReason = `${tooTightPct}% reported Too Tight on size ${sizeLabel} (n=${b.triedOnCount})`;
      } else if (looseRatio >= FIT_LEARNING_ISSUE_THRESHOLD) {
        suggestedSize = nextSizeDown;
        guidance = nextSizeDown
          ? `Most customers purchasing ${sizeLabel} reported a loose fit (${tooLoosePct}%, n=${b.triedOnCount}). Consider ${nextSizeDown}.`
          : `Most customers purchasing ${sizeLabel} reported a loose fit (${tooLoosePct}%, n=${b.triedOnCount}).`;
        needsReview = true;
        reviewReason = `${tooLoosePct}% reported Too Loose on size ${sizeLabel} (n=${b.triedOnCount})`;
      } else if (issueShare !== null && issueShare >= SIZE_CHART_REVIEW_ALERT_THRESHOLD) {
        needsReview = true;
        reviewReason = `${Math.round(issueShare * 100)}% reported sizing issues on size ${sizeLabel} (n=${b.triedOnCount})`;
      } else if (justRightPct !== null && justRightPct >= 70) {
        guidance = `${justRightPct}% of customers purchasing ${sizeLabel} said it fits just right (n=${b.triedOnCount}).`;
      }
    }

    bySize.push({
      sizeLabel,
      totalResponses: b.totalResponses,
      triedOnCount: b.triedOnCount,
      justRight: b.justRight,
      tooTight: b.tooTight,
      tooLoose: b.tooLoose,
      tooShort: b.tooShort,
      tooLong: b.tooLong,
      notTried: b.notTried,
      justRightPct,
      tooTightPct,
      tooLoosePct,
      tooShortPct,
      tooLongPct,
      issueShare: issueShare !== null ? Number(issueShare.toFixed(2)) : null,
      hasSufficientData,
      guidance,
      suggestedSize,
      needsReview,
      reviewReason,
    });
  }

  bySize.sort((a, b) => {
    const oa = SIZE_ORDER[a.sizeLabel] ?? 50;
    const ob = SIZE_ORDER[b.sizeLabel] ?? 50;
    if (oa !== ob) return oa - ob;
    return a.sizeLabel.localeCompare(b.sizeLabel);
  });

  const topGuidance =
    bySize.find((s) => s.needsReview && s.guidance)?.guidance ??
    bySize.find((s) => s.guidance)?.guidance ??
    null;

  return {
    productId,
    minSampleSize,
    totalTriedOn,
    bySize,
    topGuidance,
  };
}

export function buildSizeChartReviewAlerts(
  entries: readonly RawFitFeedbackEntry[],
  minSampleSize = MIN_FIT_LEARNING_SAMPLE_SIZE,
): SizeChartReviewAlertDTO[] {
  const unique = deduplicateByOrderItem(entries);
  const byProduct = new Map<string, RawFitFeedbackEntry[]>();

  for (const e of unique) {
    const list = byProduct.get(e.productId) ?? [];
    list.push(e);
    byProduct.set(e.productId, list);
  }

  const alerts: SizeChartReviewAlertDTO[] = [];

  for (const [productId, list] of byProduct.entries()) {
    const first = list[0]!;
    const learning = aggregateProductFitLearning(productId, list, [], minSampleSize);
    const flaggedSizes = learning.bySize
      .filter((s) => s.needsReview && s.hasSufficientData)
      .map((s) => ({
        sizeLabel: s.sizeLabel,
        triedOnCount: s.triedOnCount,
        tooTight: s.tooTight,
        tooLoose: s.tooLoose,
        tooShort: s.tooShort,
        tooLong: s.tooLong,
        justRight: s.justRight,
        tooTightPct: s.tooTightPct ?? 0,
        tooLoosePct: s.tooLoosePct ?? 0,
        issueShare: s.issueShare ?? 0,
        reason: s.reviewReason ?? "Elevated sizing issue share",
      }));

    if (flaggedSizes.length === 0) continue;

    const maxShare = Math.max(...flaggedSizes.map((f) => f.issueShare));
    const severity: "high" | "medium" = maxShare >= 0.7 || flaggedSizes.length >= 2 ? "high" : "medium";
    const summaryReason = flaggedSizes.map((f) => f.reason).join(" · ");

    alerts.push({
      productId,
      productName: first.productName,
      productSlug: first.productSlug,
      brand: first.brand,
      category: first.category,
      audience: first.audience,
      totalTriedOn: learning.totalTriedOn,
      flaggedSizes,
      allSizes: learning.bySize,
      severity,
      summaryReason,
    });
  }

  return alerts.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === "high" ? -1 : 1;
    return b.totalTriedOn - a.totalTriedOn || a.productName.localeCompare(b.productName);
  });
}
