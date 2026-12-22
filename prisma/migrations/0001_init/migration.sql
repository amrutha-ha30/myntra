-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('CUSTOMER', 'ADMIN');

-- CreateEnum
CREATE TYPE "PreferredFit" AS ENUM ('SLIM', 'REGULAR', 'RELAXED');

-- CreateEnum
CREATE TYPE "ProductCategory" AS ENUM ('TOP', 'BOTTOM', 'FOOTWEAR', 'ACCESSORY');

-- CreateEnum
CREATE TYPE "Occasion" AS ENUM ('CASUAL', 'ETHNIC', 'PARTY', 'OFFICE');

-- CreateEnum
CREATE TYPE "ColorFamily" AS ENUM ('NEUTRAL', 'WHITE_CREAM', 'BLACK_CHARCOAL', 'BLUE_NAVY', 'EARTH_BROWN', 'GREEN_OLIVE', 'PINK_MAROON', 'FESTIVE_GOLD', 'PASTEL');

-- CreateEnum
CREATE TYPE "Pattern" AS ENUM ('SOLID', 'STRIPE', 'CHECK', 'PRINT', 'TEXTURED', 'EMBROIDERED');

-- CreateEnum
CREATE TYPE "Formality" AS ENUM ('CASUAL', 'SMART_CASUAL', 'FORMAL', 'FESTIVE');

-- CreateEnum
CREATE TYPE "GarmentCut" AS ENUM ('SLIM', 'REGULAR', 'RELAXED', 'TAILORED', 'STANDARD');

-- CreateEnum
CREATE TYPE "StretchLevel" AS ENUM ('NONE', 'LOW', 'MEDIUM', 'HIGH');

-- CreateEnum
CREATE TYPE "SizeSystem" AS ENUM ('APPAREL_ALPHA', 'FOOTWEAR_UK', 'ONE_SIZE');

-- CreateEnum
CREATE TYPE "ThirdSlotType" AS ENUM ('FOOTWEAR', 'ACCESSORY');

-- CreateEnum
CREATE TYPE "OutfitSlot" AS ENUM ('TOP', 'BOTTOM', 'THIRD');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('CONFIRMED_MOCK', 'CANCELLED_MOCK');

-- CreateEnum
CREATE TYPE "FitOutcome" AS ENUM ('JUST_RIGHT', 'TOO_TIGHT', 'TOO_LOOSE', 'TOO_SHORT', 'TOO_LONG', 'NOT_TRIED');

-- CreateEnum
CREATE TYPE "ReturnReason" AS ENUM ('SIZE', 'STYLE', 'QUALITY', 'OTHER');

-- CreateTable
CREATE TABLE "user" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "role" "Role" NOT NULL DEFAULT 'CUSTOMER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session" (
    "id" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "userId" TEXT NOT NULL,

    CONSTRAINT "session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "idToken" TEXT,
    "accessTokenExpiresAt" TIMESTAMP(3),
    "refreshTokenExpiresAt" TIMESTAMP(3),
    "scope" TEXT,
    "password" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "verification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fit_profile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "heightCm" DOUBLE PRECISION,
    "weightKg" DOUBLE PRECISION,
    "preferredFit" "PreferredFit" NOT NULL DEFAULT 'REGULAR',
    "chestCm" DOUBLE PRECISION,
    "waistCm" DOUBLE PRECISION,
    "hipCm" DOUBLE PRECISION,
    "usualShoeSize" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fit_profile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "size_chart" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "brand" TEXT NOT NULL,
    "category" "ProductCategory" NOT NULL,
    "sizeSystem" "SizeSystem" NOT NULL,
    "isSyntheticDemo" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "size_chart_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "size_chart_row" (
    "id" TEXT NOT NULL,
    "sizeChartId" TEXT NOT NULL,
    "sizeLabel" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "garmentChestCm" DOUBLE PRECISION,
    "garmentShoulderCm" DOUBLE PRECISION,
    "garmentLengthCm" DOUBLE PRECISION,
    "garmentWaistCm" DOUBLE PRECISION,
    "garmentHipCm" DOUBLE PRECISION,
    "garmentInseamCm" DOUBLE PRECISION,
    "shoeSizeUk" DOUBLE PRECISION,
    "footLengthCm" DOUBLE PRECISION,
    "refHeightCm" DOUBLE PRECISION,
    "refWeightKg" DOUBLE PRECISION,

    CONSTRAINT "size_chart_row_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "brand" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" "ProductCategory" NOT NULL,
    "occasions" "Occasion"[],
    "pricePaise" INTEGER NOT NULL,
    "compareAtPricePaise" INTEGER,
    "images" TEXT[],
    "imageAlt" TEXT NOT NULL,
    "primaryColor" TEXT NOT NULL,
    "colorFamily" "ColorFamily" NOT NULL,
    "pattern" "Pattern" NOT NULL,
    "formality" "Formality" NOT NULL,
    "cut" "GarmentCut" NOT NULL,
    "fabric" TEXT NOT NULL,
    "stretchLevel" "StretchLevel" NOT NULL DEFAULT 'NONE',
    "sizeChartId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "demoScenarioTag" TEXT,
    "sortRank" INTEGER NOT NULL DEFAULT 100,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_variant" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "sizeLabel" TEXT NOT NULL,
    "stockQuantity" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_variant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outfit" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "occasion" "Occasion" NOT NULL,
    "budgetPaise" INTEGER NOT NULL,
    "thirdSlotType" "ThirdSlotType" NOT NULL DEFAULT 'FOOTWEAR',
    "sharingEnabled" BOOLEAN NOT NULL DEFAULT false,
    "shareToken" TEXT,
    "styleNotes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "isSeedData" BOOLEAN NOT NULL DEFAULT false,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "outfit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outfit_item" (
    "id" TEXT NOT NULL,
    "outfitId" TEXT NOT NULL,
    "slot" "OutfitSlot" NOT NULL,
    "productId" TEXT NOT NULL,
    "selectedVariantId" TEXT,
    "isLocked" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "outfit_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outfit_save" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "outfitId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "outfit_save_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cart" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cart_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cart_item" (
    "id" TEXT NOT NULL,
    "cartId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cart_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order" (
    "id" TEXT NOT NULL,
    "orderNumber" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'CONFIRMED_MOCK',
    "subtotalPaise" INTEGER NOT NULL,
    "shippingPaise" INTEGER NOT NULL DEFAULT 0,
    "totalPaise" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "isMock" BOOLEAN NOT NULL DEFAULT true,
    "isSeedData" BOOLEAN NOT NULL DEFAULT false,
    "shippingName" TEXT,
    "shippingCity" TEXT,
    "shippingNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_item" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "productSlugSnapshot" TEXT NOT NULL,
    "productNameSnapshot" TEXT NOT NULL,
    "brandSnapshot" TEXT NOT NULL,
    "categorySnapshot" "ProductCategory" NOT NULL,
    "imageSnapshot" TEXT NOT NULL,
    "sizeSnapshot" TEXT NOT NULL,
    "unitPricePaiseSnapshot" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "lineTotalPaiseSnapshot" INTEGER NOT NULL,

    CONSTRAINT "order_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "checkout_attempt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "requestFingerprint" TEXT NOT NULL,
    "orderId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "checkout_attempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fit_feedback" (
    "id" TEXT NOT NULL,
    "orderItemId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "fitOutcome" "FitOutcome" NOT NULL,
    "wouldReturn" BOOLEAN NOT NULL DEFAULT false,
    "returnReason" "ReturnReason",
    "comment" TEXT,
    "isSeedData" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fit_feedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_email_key" ON "user"("email");

-- CreateIndex
CREATE UNIQUE INDEX "session_token_key" ON "session"("token");

-- CreateIndex
CREATE INDEX "session_userId_idx" ON "session"("userId");

-- CreateIndex
CREATE INDEX "account_userId_idx" ON "account"("userId");

-- CreateIndex
CREATE INDEX "verification_identifier_idx" ON "verification"("identifier");

-- CreateIndex
CREATE UNIQUE INDEX "fit_profile_userId_key" ON "fit_profile"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "size_chart_code_key" ON "size_chart"("code");

-- CreateIndex
CREATE INDEX "size_chart_category_sizeSystem_idx" ON "size_chart"("category", "sizeSystem");

-- CreateIndex
CREATE INDEX "size_chart_row_sizeChartId_sortOrder_idx" ON "size_chart_row"("sizeChartId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "size_chart_row_sizeChartId_sizeLabel_key" ON "size_chart_row"("sizeChartId", "sizeLabel");

-- CreateIndex
CREATE UNIQUE INDEX "product_slug_key" ON "product"("slug");

-- CreateIndex
CREATE INDEX "product_category_isActive_idx" ON "product"("category", "isActive");

-- CreateIndex
CREATE INDEX "product_pricePaise_idx" ON "product"("pricePaise");

-- CreateIndex
CREATE INDEX "product_isActive_sortRank_idx" ON "product"("isActive", "sortRank");

-- CreateIndex
CREATE INDEX "product_createdAt_idx" ON "product"("createdAt");

-- CreateIndex
CREATE INDEX "product_isFeatured_isActive_idx" ON "product"("isFeatured", "isActive");

-- CreateIndex
CREATE INDEX "product_variant_sizeLabel_isActive_stockQuantity_idx" ON "product_variant"("sizeLabel", "isActive", "stockQuantity");

-- CreateIndex
CREATE INDEX "product_variant_productId_isActive_idx" ON "product_variant"("productId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "product_variant_productId_sizeLabel_key" ON "product_variant"("productId", "sizeLabel");

-- CreateIndex
CREATE UNIQUE INDEX "outfit_shareToken_key" ON "outfit"("shareToken");

-- CreateIndex
CREATE INDEX "outfit_ownerId_deletedAt_idx" ON "outfit"("ownerId", "deletedAt");

-- CreateIndex
CREATE INDEX "outfit_sharingEnabled_deletedAt_idx" ON "outfit"("sharingEnabled", "deletedAt");

-- CreateIndex
CREATE INDEX "outfit_item_productId_idx" ON "outfit_item"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "outfit_item_outfitId_slot_key" ON "outfit_item"("outfitId", "slot");

-- CreateIndex
CREATE INDEX "outfit_save_outfitId_idx" ON "outfit_save"("outfitId");

-- CreateIndex
CREATE INDEX "outfit_save_userId_createdAt_idx" ON "outfit_save"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "outfit_save_userId_outfitId_key" ON "outfit_save"("userId", "outfitId");

-- CreateIndex
CREATE UNIQUE INDEX "cart_userId_key" ON "cart"("userId");

-- CreateIndex
CREATE INDEX "cart_item_cartId_idx" ON "cart_item"("cartId");

-- CreateIndex
CREATE UNIQUE INDEX "cart_item_cartId_variantId_key" ON "cart_item"("cartId", "variantId");

-- CreateIndex
CREATE UNIQUE INDEX "order_orderNumber_key" ON "order"("orderNumber");

-- CreateIndex
CREATE INDEX "order_userId_createdAt_idx" ON "order"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "order_isSeedData_createdAt_idx" ON "order"("isSeedData", "createdAt");

-- CreateIndex
CREATE INDEX "order_item_orderId_idx" ON "order_item"("orderId");

-- CreateIndex
CREATE INDEX "order_item_productId_idx" ON "order_item"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "checkout_attempt_userId_idempotencyKey_key" ON "checkout_attempt"("userId", "idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "fit_feedback_orderItemId_key" ON "fit_feedback"("orderItemId");

-- CreateIndex
CREATE INDEX "fit_feedback_userId_createdAt_idx" ON "fit_feedback"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "fit_feedback_fitOutcome_isSeedData_idx" ON "fit_feedback"("fitOutcome", "isSeedData");

-- CreateIndex
CREATE INDEX "fit_feedback_isSeedData_createdAt_idx" ON "fit_feedback"("isSeedData", "createdAt");

-- AddForeignKey
ALTER TABLE "session" ADD CONSTRAINT "session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account" ADD CONSTRAINT "account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fit_profile" ADD CONSTRAINT "fit_profile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "size_chart_row" ADD CONSTRAINT "size_chart_row_sizeChartId_fkey" FOREIGN KEY ("sizeChartId") REFERENCES "size_chart"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product" ADD CONSTRAINT "product_sizeChartId_fkey" FOREIGN KEY ("sizeChartId") REFERENCES "size_chart"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_variant" ADD CONSTRAINT "product_variant_productId_fkey" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outfit" ADD CONSTRAINT "outfit_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outfit_item" ADD CONSTRAINT "outfit_item_outfitId_fkey" FOREIGN KEY ("outfitId") REFERENCES "outfit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outfit_item" ADD CONSTRAINT "outfit_item_productId_fkey" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outfit_item" ADD CONSTRAINT "outfit_item_selectedVariantId_fkey" FOREIGN KEY ("selectedVariantId") REFERENCES "product_variant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outfit_save" ADD CONSTRAINT "outfit_save_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outfit_save" ADD CONSTRAINT "outfit_save_outfitId_fkey" FOREIGN KEY ("outfitId") REFERENCES "outfit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart" ADD CONSTRAINT "cart_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_item" ADD CONSTRAINT "cart_item_cartId_fkey" FOREIGN KEY ("cartId") REFERENCES "cart"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_item" ADD CONSTRAINT "cart_item_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "product_variant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order" ADD CONSTRAINT "order_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_productId_fkey" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "product_variant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "checkout_attempt" ADD CONSTRAINT "checkout_attempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "checkout_attempt" ADD CONSTRAINT "checkout_attempt_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fit_feedback" ADD CONSTRAINT "fit_feedback_orderItemId_fkey" FOREIGN KEY ("orderItemId") REFERENCES "order_item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fit_feedback" ADD CONSTRAINT "fit_feedback_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- FitTogether domain integrity CHECK constraints
ALTER TABLE "product" ADD CONSTRAINT "product_price_non_negative" CHECK ("pricePaise" >= 0);
ALTER TABLE "product_variant" ADD CONSTRAINT "product_variant_stock_non_negative" CHECK ("stockQuantity" >= 0);
ALTER TABLE "cart_item" ADD CONSTRAINT "cart_item_quantity_bounds" CHECK ("quantity" > 0 AND "quantity" <= 10);
ALTER TABLE "order" ADD CONSTRAINT "order_totals_non_negative" CHECK ("subtotalPaise" >= 0 AND "shippingPaise" >= 0 AND "totalPaise" >= 0);
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_quantity_positive" CHECK ("quantity" > 0);
