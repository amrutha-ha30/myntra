import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/api-response";
import type { CatalogQueryInput } from "@/schemas";
import type {
  CatalogListResponse,
  ProductDetailDTO,
  ProductSummaryDTO,
  SizeChartDTO,
} from "@/types";
import { expandAudienceFilter } from "@/lib/constants";
import type { OutfitEngineProduct } from "@/server/domain/outfit-engine";

const productSummaryInclude = {
  variants: {
    orderBy: [{ sizeLabel: "asc" as const }],
  },
} satisfies Prisma.ProductInclude;

type ProductWithVariants = Prisma.ProductGetPayload<{
  include: typeof productSummaryInclude;
}>;

type ProductWithChart = Prisma.ProductGetPayload<{
  include: {
    variants: true;
    sizeChart: { include: { rows: true } };
  };
}>;

const APPAREL_SIZE_ORDER: Record<string, number> = {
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
  ONE_SIZE: 99,
};

function sortVariants<T extends { sizeLabel: string }>(variants: T[]): T[] {
  return [...variants].sort((a, b) => {
    const oa = APPAREL_SIZE_ORDER[a.sizeLabel] ?? 50;
    const ob = APPAREL_SIZE_ORDER[b.sizeLabel] ?? 50;
    if (oa !== ob) return oa - ob;
    return a.sizeLabel.localeCompare(b.sizeLabel);
  });
}

export function mapProductSummary(p: ProductWithVariants): ProductSummaryDTO {
  const orderedVariants = sortVariants(p.variants);
  const availableSizes = orderedVariants
    .filter((v) => v.isActive && v.stockQuantity > 0)
    .map((v) => v.sizeLabel);

  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    brand: p.brand,
    description: p.description,
    category: p.category,
    audience: p.audience,
    occasions: p.occasions,
    pricePaise: p.pricePaise,
    compareAtPricePaise: p.compareAtPricePaise,
    images: p.images,
    imageAlt: p.imageAlt,
    primaryColor: p.primaryColor,
    colorFamily: p.colorFamily,
    pattern: p.pattern,
    formality: p.formality,
    cut: p.cut,
    fabric: p.fabric,
    stretchLevel: p.stretchLevel,
    isActive: p.isActive,
    isFeatured: p.isFeatured,
    demoScenarioTag: p.demoScenarioTag,
    inStock: p.isActive && availableSizes.length > 0,
    availableSizes,
    variants: orderedVariants.map((v) => ({
      id: v.id,
      productId: v.productId,
      sizeLabel: v.sizeLabel,
      stockQuantity: v.stockQuantity,
      isActive: v.isActive,
    })),
  };
}

export function mapSizeChart(
  chart: NonNullable<ProductWithChart["sizeChart"]>,
): SizeChartDTO {
  return {
    id: chart.id,
    code: chart.code,
    name: chart.name,
    brand: chart.brand,
    category: chart.category,
    audience: chart.audience,
    sizeSystem: chart.sizeSystem,
    isSyntheticDemo: chart.isSyntheticDemo,
    notes: chart.notes,
    rows: [...chart.rows]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((r) => ({
        id: r.id,
        sizeLabel: r.sizeLabel,
        sortOrder: r.sortOrder,
        garmentChestCm: r.garmentChestCm,
        garmentShoulderCm: r.garmentShoulderCm,
        garmentLengthCm: r.garmentLengthCm,
        garmentWaistCm: r.garmentWaistCm,
        garmentHipCm: r.garmentHipCm,
        garmentInseamCm: r.garmentInseamCm,
        shoeSizeUk: r.shoeSizeUk,
        footLengthCm: r.footLengthCm,
        refHeightCm: r.refHeightCm,
        refWeightKg: r.refWeightKg,
      })),
  };
}

export function mapProductDetail(p: ProductWithChart): ProductDetailDTO {
  return {
    ...mapProductSummary(p),
    sizeChart: p.sizeChart ? mapSizeChart(p.sizeChart) : null,
  };
}

export async function listCatalogProducts(
  query: CatalogQueryInput,
): Promise<CatalogListResponse> {
  const where: Prisma.ProductWhereInput = {
    isActive: true,
  };

  if (query.audience && query.audience.length > 0) {
    where.audience = { in: expandAudienceFilter(query.audience) };
  }

  if (query.category && query.category.length > 0) {
    where.category = { in: query.category };
  }

  if (query.occasion && query.occasion.length > 0) {
    where.occasions = { hasSome: query.occasion };
  }

  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    where.pricePaise = {
      ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}),
      ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}),
    };
  }

  if (query.size && query.size.length > 0) {
    where.variants = {
      some: {
        sizeLabel: { in: query.size },
        isActive: true,
        stockQuantity: { gt: 0 },
      },
    };
  }

  if (query.q && query.q.length > 0) {
    where.OR = [
      { name: { contains: query.q, mode: "insensitive" } },
      { brand: { contains: query.q, mode: "insensitive" } },
      { description: { contains: query.q, mode: "insensitive" } },
      { fabric: { contains: query.q, mode: "insensitive" } },
      { primaryColor: { contains: query.q, mode: "insensitive" } },
    ];
  }

  let orderBy: Prisma.ProductOrderByWithRelationInput[];
  switch (query.sort) {
    case "price_asc":
      orderBy = [{ pricePaise: "asc" }, { id: "asc" }];
      break;
    case "price_desc":
      orderBy = [{ pricePaise: "desc" }, { id: "asc" }];
      break;
    case "newest":
      orderBy = [{ createdAt: "desc" }, { id: "asc" }];
      break;
    case "recommended":
    default:
      orderBy = [{ sortRank: "asc" }, { isFeatured: "desc" }, { id: "asc" }];
      break;
  }

  const skip = (query.page - 1) * query.pageSize;

  const [items, total, agg] = await Promise.all([
    prisma.product.findMany({
      where,
      include: productSummaryInclude,
      orderBy,
      skip,
      take: query.pageSize,
    }),
    prisma.product.count({ where }),
    prisma.product.aggregate({
      where: { isActive: true },
      _min: { pricePaise: true },
      _max: { pricePaise: true },
    }),
  ]);

  return {
    items: items.map(mapProductSummary),
    total,
    page: query.page,
    pageSize: query.pageSize,
    totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    facets: {
      priceRangePaise: {
        min: agg._min.pricePaise ?? 0,
        max: agg._max.pricePaise ?? 500_000,
      },
    },
  };
}

export async function getProductByIdOrSlug(idOrSlug: string): Promise<ProductDetailDTO> {
  const product = await prisma.product.findFirst({
    where: {
      OR: [{ id: idOrSlug }, { slug: idOrSlug }],
      isActive: true,
    },
    include: {
      variants: true,
      sizeChart: { include: { rows: true } },
    },
  });

  if (!product) {
    throw new AppError("PRODUCT_NOT_FOUND", "This product could not be found.", 404);
  }

  return mapProductDetail(product);
}

export async function getProductsByIds(ids: string[]): Promise<ProductSummaryDTO[]> {
  if (ids.length === 0) return [];
  const uniqueIds = Array.from(new Set(ids));
  const products = await prisma.product.findMany({
    where: { id: { in: uniqueIds } },
    include: productSummaryInclude,
  });
  return products.map(mapProductSummary);
}

export async function getAllCatalogProductsForBuilder(): Promise<ProductSummaryDTO[]> {
  const products = await prisma.product.findMany({
    where: { isActive: true },
    include: productSummaryInclude,
    orderBy: [{ sortRank: "asc" }, { pricePaise: "asc" }, { id: "asc" }],
  });
  return products.map(mapProductSummary);
}

export async function getEngineCatalog(): Promise<OutfitEngineProduct[]> {
  const products = await prisma.product.findMany({
    where: { isActive: true },
    include: {
      variants: true,
    },
    orderBy: [{ id: "asc" }],
  });
  return products.map((p) => ({
    id: p.id,
    name: p.name,
    brand: p.brand,
    category: p.category,
    audience: p.audience,
    occasions: p.occasions,
    pricePaise: p.pricePaise,
    colorFamily: p.colorFamily,
    pattern: p.pattern,
    formality: p.formality,
    isActive: p.isActive,
    variants: p.variants.map((v) => ({
      id: v.id,
      sizeLabel: v.sizeLabel,
      stockQuantity: v.stockQuantity,
      isActive: v.isActive,
    })),
  }));
}

export async function getFeaturedProducts(limit = 8): Promise<ProductSummaryDTO[]> {
  const products = await prisma.product.findMany({
    where: { isActive: true, isFeatured: true },
    include: productSummaryInclude,
    orderBy: [{ sortRank: "asc" }, { id: "asc" }],
    take: limit,
  });
  return products.map(mapProductSummary);
}
