import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

/**
 * Destructive reset script strictly restricted to local/development demo databases.
 * Requires ALLOW_DEMO_RESET=true and NODE_ENV !== "production".
 */
async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to run destructive demo reset in production.");
  }
  if (process.env.ALLOW_DEMO_RESET !== "true") {
    throw new Error("Set ALLOW_DEMO_RESET=true explicitly to confirm destructive demo reset.");
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString || !/localhost|127\.0\.0\.1|postgres/.test(connectionString)) {
    throw new Error("Demo reset is only allowed against a local PostgreSQL host.");
  }

  const pool = new Pool({ connectionString });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

  try {
    await prisma.fitFeedback.deleteMany();
    await prisma.checkoutAttempt.deleteMany();
    await prisma.orderItem.deleteMany();
    await prisma.order.deleteMany();
    await prisma.cartItem.deleteMany();
    await prisma.cart.deleteMany();
    await prisma.outfitSave.deleteMany();
    await prisma.outfitItem.deleteMany();
    await prisma.outfit.deleteMany();
    await prisma.productVariant.deleteMany();
    await prisma.product.deleteMany();
    await prisma.sizeChartRow.deleteMany();
    await prisma.sizeChart.deleteMany();
    console.log("Demo tables cleared. Run `npm run db:seed` to repopulate fixtures.");
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
