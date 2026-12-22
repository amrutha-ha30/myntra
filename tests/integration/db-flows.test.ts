import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Pool } from "pg";

const testDbUrl = process.env.TEST_DATABASE_URL;

async function isPostgresReachable(url: string | undefined): Promise<boolean> {
  if (!url) return false;
  const pool = new Pool({ connectionString: url, connectionTimeoutMillis: 1500 });
  try {
    await pool.query("SELECT 1");
    return true;
  } catch {
    return false;
  } finally {
    await pool.end().catch(() => undefined);
  }
}

describe("Database Integration Suite (requires TEST_DATABASE_URL)", async () => {
  const available = await isPostgresReachable(testDbUrl);

  if (!available) {
    it.skip("skipped because PostgreSQL TEST_DATABASE_URL is not running in this environment", () => {
      expect(available).toBe(false);
    });
    return;
  }

  let pool: Pool;

  beforeAll(async () => {
    process.env.DATABASE_URL = testDbUrl;
    pool = new Pool({ connectionString: testDbUrl });
  });

  afterAll(async () => {
    await pool.end();
  });

  it("enforces non-negative stock constraint in PostgreSQL", async () => {
    await expect(
      pool.query(
        `UPDATE "product_variant" SET "stockQuantity" = -1 WHERE id = (SELECT id FROM "product_variant" LIMIT 1)`,
      ),
    ).rejects.toThrow();
  });

  it("prevents duplicate outfit save rows from inflating save count", async () => {
    const userRes = await pool.query(`SELECT id FROM "user" LIMIT 1`);
    const outfitRes = await pool.query(`SELECT id FROM "outfit" LIMIT 1`);
    if (userRes.rowCount === 0 || outfitRes.rowCount === 0) return;
    const userId = userRes.rows[0].id;
    const outfitId = outfitRes.rows[0].id;

    await pool.query(
      `INSERT INTO "outfit_save" (id, "userId", "outfitId") VALUES (gen_random_uuid()::text, $1, $2) ON CONFLICT ("userId", "outfitId") DO NOTHING`,
      [userId, outfitId],
    );
    await expect(
      pool.query(
        `INSERT INTO "outfit_save" (id, "userId", "outfitId") VALUES (gen_random_uuid()::text, $1, $2)`,
        [userId, outfitId],
      ),
    ).rejects.toThrow();
  });
});
