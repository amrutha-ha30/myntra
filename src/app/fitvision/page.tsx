import { getAllCatalogProductsForBuilder } from "@/server/services/catalog.service";
import { getTryOnConfigStatus } from "@/server/services/fitvision-tryon.service";
import { FitVisionClient } from "@/components/fitvision/fitvision-client";
import type { ProductSummaryDTO } from "@/types";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "FitVision AI",
};

export default async function FitVisionPage() {
  let catalog: ProductSummaryDTO[] = [];
  try {
    catalog = await getAllCatalogProductsForBuilder();
  } catch {
    // Render graceful empty catalog state if DB is temporarily unreachable
  }

  const initialTryOnStatus = getTryOnConfigStatus();

  return (
    <FitVisionClient
      catalog={catalog}
      initialTryOnStatus={initialTryOnStatus}
    />
  );
}
