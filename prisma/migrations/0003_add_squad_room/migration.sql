-- CreateEnum
CREATE TYPE "SquadRoomStatus" AS ENUM ('LOBBY', 'STYLED');

-- CreateTable
CREATE TABLE "squad_room" (
    "id" TEXT NOT NULL,
    "inviteCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "occasion" "Occasion" NOT NULL DEFAULT 'ETHNIC',
    "palette" "ColorFamily"[],
    "hostUserId" TEXT NOT NULL,
    "status" "SquadRoomStatus" NOT NULL DEFAULT 'LOBBY',
    "harmonyScore" INTEGER,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "squad_room_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "squad_participant" (
    "id" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "roleLabel" TEXT NOT NULL,
    "audience" "Audience" NOT NULL DEFAULT 'WOMEN',
    "budgetPaise" INTEGER NOT NULL DEFAULT 500000,
    "preferredFit" "PreferredFit" NOT NULL DEFAULT 'REGULAR',
    "sizeLabel" TEXT,
    "heightCm" DOUBLE PRECISION,
    "weightKg" DOUBLE PRECISION,
    "chestCm" DOUBLE PRECISION,
    "waistCm" DOUBLE PRECISION,
    "hipCm" DOUBLE PRECISION,
    "usualShoeSize" DOUBLE PRECISION,
    "isHost" BOOLEAN NOT NULL DEFAULT false,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "squad_participant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "squad_outfit_item" (
    "id" TEXT NOT NULL,
    "participantId" TEXT NOT NULL,
    "slot" "OutfitSlot" NOT NULL,
    "productId" TEXT NOT NULL,
    "variantId" TEXT,
    "isLocked" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "squad_outfit_item_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "squad_room_inviteCode_key" ON "squad_room"("inviteCode");
CREATE INDEX "squad_room_hostUserId_idx" ON "squad_room"("hostUserId");
CREATE INDEX "squad_room_inviteCode_idx" ON "squad_room"("inviteCode");

CREATE UNIQUE INDEX "squad_participant_roomId_userId_key" ON "squad_participant"("roomId", "userId");
CREATE INDEX "squad_participant_roomId_idx" ON "squad_participant"("roomId");

CREATE UNIQUE INDEX "squad_outfit_item_participantId_slot_key" ON "squad_outfit_item"("participantId", "slot");
CREATE INDEX "squad_outfit_item_productId_idx" ON "squad_outfit_item"("productId");

-- AddForeignKey
ALTER TABLE "squad_room" ADD CONSTRAINT "squad_room_hostUserId_fkey" FOREIGN KEY ("hostUserId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "squad_participant" ADD CONSTRAINT "squad_participant_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "squad_room"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "squad_participant" ADD CONSTRAINT "squad_participant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "squad_outfit_item" ADD CONSTRAINT "squad_outfit_item_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "squad_participant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "squad_outfit_item" ADD CONSTRAINT "squad_outfit_item_productId_fkey" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "squad_outfit_item" ADD CONSTRAINT "squad_outfit_item_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "product_variant"("id") ON DELETE SET NULL ON UPDATE CASCADE;
