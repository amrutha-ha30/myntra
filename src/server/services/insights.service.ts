import "server-only";
import { prisma } from "@/lib/prisma";
import { SIZING_ISSUE_OUTCOMES } from "@/lib/constants";
import { buildSizeChartReviewAlerts } from "@/server/domain/fit-learning";
import type { Audience, InsightsDTO, ProductCategory } from "@/types";

const ISSUE_SET = new Set<string>(SIZING_ISSUE_OUTCOMES);

export async function getStoreInsights(
  includeDemoData: boolean,
  audienceFilter: Audience | null = null,
): Promise<InsightsDTO> {
  const feedbackWhere = {
    ...(includeDemoData ? {} : { isSeedData: false }),
    ...(audienceFilter ? { orderItem: { audienceSnapshot: audienceFilter } } : {}),
  };
  const outfitWhere = {
    deletedAt: null,
    ...(includeDemoData ? {} : { isSeedData: false }),
    ...(audienceFilter ? { audience: audienceFilter } : {}),
  };
  const orderWhere = includeDemoData ? {} : { isSeedData: false };

  const [allFeedback, outfits, totalOrders] = await Promise.all([
    prisma.fitFeedback.findMany({
      where: feedbackWhere,
      include: {
        orderItem: {
          select: {
            productId: true,
            productNameSnapshot: true,
            productSlugSnapshot: true,
            brandSnapshot: true,
            categorySnapshot: true,
            audienceSnapshot: true,
            sizeSnapshot: true,
          },
        },
      },
      orderBy: [{ updatedAt: "desc" }],
    }),
    prisma.outfit.findMany({
      where: outfitWhere,
      include: {
        saves: { select: { userId: true } },
        items: {
          include: {
            product: { select: { pricePaise: true, images: true } },
          },
        },
      },
    }),
    prisma.order.count({ where: orderWhere }),
  ]);

  // Distinct OutfitSave count per outfit (unique(userId, outfitId) enforced in DB too)
  const mostSavedOutfits = outfits
    .map((o) => {
      const distinctSavers = new Set(o.saves.map((s) => s.userId)).size;
      const topItem = o.items.find((i) => i.slot === "TOP") ?? o.items[0];
      return {
        id: o.id,
        title: o.title,
        audience: o.audience,
        occasion: o.occasion,
        saveCount: distinctSavers,
        totalPricePaise: o.items.reduce((sum, i) => sum + i.product.pricePaise, 0),
        thumbnail: topItem?.product.images[0] ?? null,
        sharingEnabled: o.sharingEnabled,
        shareToken: o.sharingEnabled ? o.shareToken : null,
        isSeedData: o.isSeedData,
      };
    })
    .sort((a, b) => b.saveCount - a.saveCount || a.title.localeCompare(b.title))
    .slice(0, 10);

  // Summary metrics with explicit definitions (NOT_TRIED excluded from sizing-issue denominator)
  const totalFeedbackResponses = allFeedback.length;
  const triedOnFeedback = allFeedback.filter((f) => f.fitOutcome !== "NOT_TRIED");
  const triedOnFeedbackCount = triedOnFeedback.length;
  const justRightCount = allFeedback.filter((f) => f.fitOutcome === "JUST_RIGHT").length;
  const sizingIssueCount = allFeedback.filter((f) => ISSUE_SET.has(f.fitOutcome)).length;
  const returnIntentCount = allFeedback.filter((f) => f.wouldReturn).length;

  const sizingIssueShare =
    triedOnFeedbackCount > 0 ? sizingIssueCount / triedOnFeedbackCount : null;
  const returnIntentShare =
    totalFeedbackResponses > 0 ? returnIntentCount / totalFeedbackResponses : null;

  // Breakdowns by product and category
  const byProduct = new Map<
    string,
    InsightsDTO["sizingIssuesByProduct"][number]
  >();
  const byCategory = new Map<
    ProductCategory,
    InsightsDTO["sizingIssuesByCategory"][number]
  >();
  const byAudience = new Map<
    Audience,
    InsightsDTO["sizingIssuesByAudience"][number]
  >();

  for (const cat of ["TOP", "BOTTOM", "FOOTWEAR", "ACCESSORY"] as ProductCategory[]) {
    byCategory.set(cat, {
      category: cat,
      totalResponses: 0,
      tooTight: 0,
      tooLoose: 0,
      tooShort: 0,
      tooLong: 0,
      totalIssues: 0,
    });
  }

  for (const aud of ["MEN", "WOMEN", "KIDS", "UNISEX"] as Audience[]) {
    byAudience.set(aud, {
      audience: aud,
      totalResponses: 0,
      tooTight: 0,
      tooLoose: 0,
      tooShort: 0,
      tooLong: 0,
      totalIssues: 0,
      wouldReturnCount: 0,
    });
  }

  for (const f of allFeedback) {
    const oi = f.orderItem;
    let prod = byProduct.get(oi.productId);
    if (!prod) {
      prod = {
        productId: oi.productId,
        productName: oi.productNameSnapshot,
        productSlug: oi.productSlugSnapshot,
        brand: oi.brandSnapshot,
        category: oi.categorySnapshot,
        audience: oi.audienceSnapshot,
        totalResponses: 0,
        tooTight: 0,
        tooLoose: 0,
        tooShort: 0,
        tooLong: 0,
        justRight: 0,
        notTried: 0,
        totalIssues: 0,
        wouldReturnCount: 0,
      };
      byProduct.set(oi.productId, prod);
    }

    const cat = byCategory.get(oi.categorySnapshot)!;
    const aud = byAudience.get(oi.audienceSnapshot)!;

    prod.totalResponses += 1;
    cat.totalResponses += 1;
    aud.totalResponses += 1;
    if (f.wouldReturn) {
      prod.wouldReturnCount += 1;
      aud.wouldReturnCount += 1;
    }

    switch (f.fitOutcome) {
      case "TOO_TIGHT":
        prod.tooTight += 1;
        prod.totalIssues += 1;
        cat.tooTight += 1;
        cat.totalIssues += 1;
        aud.tooTight += 1;
        aud.totalIssues += 1;
        break;
      case "TOO_LOOSE":
        prod.tooLoose += 1;
        prod.totalIssues += 1;
        cat.tooLoose += 1;
        cat.totalIssues += 1;
        aud.tooLoose += 1;
        aud.totalIssues += 1;
        break;
      case "TOO_SHORT":
        prod.tooShort += 1;
        prod.totalIssues += 1;
        cat.tooShort += 1;
        cat.totalIssues += 1;
        aud.tooShort += 1;
        aud.totalIssues += 1;
        break;
      case "TOO_LONG":
        prod.tooLong += 1;
        prod.totalIssues += 1;
        cat.tooLong += 1;
        cat.totalIssues += 1;
        aud.tooLong += 1;
        aud.totalIssues += 1;
        break;
      case "JUST_RIGHT":
        prod.justRight += 1;
        break;
      case "NOT_TRIED":
        prod.notTried += 1;
        break;
    }
  }

  const sizingIssuesByProduct = Array.from(byProduct.values()).sort(
    (a, b) => b.totalIssues - a.totalIssues || b.totalResponses - a.totalResponses || a.productName.localeCompare(b.productName),
  );

  const sizingIssuesByCategory = Array.from(byCategory.values());
  const sizingIssuesByAudience = Array.from(byAudience.values());

  const sizeChartAlerts = buildSizeChartReviewAlerts(
    allFeedback.map((f) => ({
      orderItemId: f.orderItemId,
      productId: f.orderItem.productId,
      productName: f.orderItem.productNameSnapshot,
      productSlug: f.orderItem.productSlugSnapshot,
      brand: f.orderItem.brandSnapshot,
      category: f.orderItem.categorySnapshot,
      audience: f.orderItem.audienceSnapshot,
      sizeLabel: f.orderItem.sizeSnapshot,
      fitOutcome: f.fitOutcome,
      wouldReturn: f.wouldReturn,
    })),
  );

  const recentFeedback = allFeedback.slice(0, 15).map((f) => ({
    id: f.id,
    productName: f.orderItem.productNameSnapshot,
    productSlug: f.orderItem.productSlugSnapshot,
    brand: f.orderItem.brandSnapshot,
    category: f.orderItem.categorySnapshot,
    audience: f.orderItem.audienceSnapshot,
    purchasedSize: f.orderItem.sizeSnapshot,
    fitOutcome: f.fitOutcome,
    wouldReturn: f.wouldReturn,
    returnReason: f.returnReason,
    comment: f.comment,
    isSeedData: f.isSeedData,
    submittedAt: f.updatedAt.toISOString(),
  }));

  return {
    includeDemoData,
    audienceFilter,
    generatedAt: new Date().toISOString(),
    summary: {
      totalFeedbackResponses,
      triedOnFeedbackCount,
      justRightCount,
      sizingIssueCount,
      sizingIssueShare,
      returnIntentCount,
      returnIntentShare,
      totalSavedOutfits: outfits.length,
      totalOrders,
    },
    mostSavedOutfits,
    sizingIssuesByProduct,
    sizingIssuesByCategory,
    sizingIssuesByAudience,
    sizeChartAlerts,
    recentFeedback,
  };
}
