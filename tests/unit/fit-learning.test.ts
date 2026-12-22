import { describe, expect, it } from "vitest";
import {
  aggregateProductFitLearning,
  buildSizeChartReviewAlerts,
  type RawFitFeedbackEntry,
} from "@/server/domain/fit-learning";

function fb(
  orderItemId: string,
  sizeLabel: string,
  fitOutcome: RawFitFeedbackEntry["fitOutcome"],
  productId = "p1",
): RawFitFeedbackEntry {
  return {
    orderItemId,
    productId,
    productName: "Classic Slim Shirt",
    productSlug: "classic-slim-shirt",
    brand: "Kora",
    category: "TOP",
    sizeLabel,
    fitOutcome,
    wouldReturn: fitOutcome === "TOO_TIGHT" || fitOutcome === "TOO_LOOSE",
  };
}

describe("visible fit learning & size chart intelligence", () => {
  it("does not show guidance or alerts below minimum sample size", () => {
    const result = aggregateProductFitLearning(
      "p1",
      [fb("o1", "M", "TOO_TIGHT"), fb("o2", "M", "TOO_TIGHT")],
      ["S", "M", "L", "XL"],
      3,
    );

    expect(result.bySize[0]?.hasSufficientData).toBe(false);
    expect(result.bySize[0]?.guidance).toBeNull();
    expect(result.bySize[0]?.needsReview).toBe(false);
    expect(result.topGuidance).toBeNull();
  });

  it("shows actionable size-up guidance when most customers report tight fit", () => {
    const entries = [
      fb("o1", "M", "TOO_TIGHT"),
      fb("o2", "M", "TOO_TIGHT"),
      fb("o3", "M", "TOO_TIGHT"),
      fb("o4", "M", "JUST_RIGHT"),
    ];

    const result = aggregateProductFitLearning("p1", entries, ["S", "M", "L", "XL"], 3);
    expect(result.bySize[0]?.tooTightPct).toBe(75);
    expect(result.bySize[0]?.suggestedSize).toBe("L");
    expect(result.topGuidance).toContain("Most customers purchasing M reported a tight fit");
    expect(result.topGuidance).toContain("Consider L");
    expect(result.bySize[0]?.needsReview).toBe(true);
  });

  it("deduplicates duplicate feedback submissions from the same orderItemId", () => {
    const entries = [
      fb("dup-1", "M", "TOO_TIGHT"),
      fb("dup-1", "M", "TOO_TIGHT"),
      fb("dup-1", "M", "TOO_TIGHT"),
    ];

    const result = aggregateProductFitLearning("p1", entries, ["S", "M", "L"], 3);
    expect(result.totalTriedOn).toBe(1);
    expect(result.bySize[0]?.hasSufficientData).toBe(false);
  });

  it("builds admin size-chart review alerts only when threshold and sample size are met", () => {
    const entries = [
      fb("o1", "M", "TOO_TIGHT", "flagged-prod"),
      fb("o2", "M", "TOO_TIGHT", "flagged-prod"),
      fb("o3", "M", "TOO_TIGHT", "flagged-prod"),
      fb("o4", "L", "JUST_RIGHT", "ok-prod"),
      fb("o5", "L", "JUST_RIGHT", "ok-prod"),
      fb("o6", "L", "JUST_RIGHT", "ok-prod"),
      fb("o7", "S", "TOO_LOOSE", "low-sample-prod"),
      fb("o8", "S", "TOO_LOOSE", "low-sample-prod"),
    ];

    const alerts = buildSizeChartReviewAlerts(entries, 3);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.productId).toBe("flagged-prod");
    expect(alerts[0]?.severity).toBe("high");
    expect(alerts[0]?.flaggedSizes[0]?.sizeLabel).toBe("M");
    expect(alerts[0]?.flaggedSizes[0]?.tooTightPct).toBe(100);
  });
});
