-- CreateEnum
CREATE TYPE "Audience" AS ENUM ('MEN', 'WOMEN', 'KIDS', 'UNISEX');

-- AlterTable: fit_profile
ALTER TABLE "fit_profile" ADD COLUMN "audience" "Audience" NOT NULL DEFAULT 'MEN';

-- AlterTable: size_chart
ALTER TABLE "size_chart" ADD COLUMN "audience" "Audience" NOT NULL DEFAULT 'UNISEX';

-- AlterTable: product
ALTER TABLE "product" ADD COLUMN "audience" "Audience" NOT NULL DEFAULT 'UNISEX';

-- CreateIndex
CREATE INDEX "product_audience_isActive_idx" ON "product"("audience", "isActive");
CREATE INDEX "product_audience_category_isActive_idx" ON "product"("audience", "category", "isActive");

-- AlterTable: outfit
ALTER TABLE "outfit" ADD COLUMN "audience" "Audience" NOT NULL DEFAULT 'MEN';

-- AlterTable: order_item
ALTER TABLE "order_item" ADD COLUMN "audienceSnapshot" "Audience" NOT NULL DEFAULT 'UNISEX';
