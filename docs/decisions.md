# Architecture & Engineering Decisions

## 1. Monolithic Next.js App Router Architecture

For a 24-hour hackathon, a single Next.js application with PostgreSQL, Prisma 7, and Better Auth avoids cross-service deployment overhead while keeping clear module boundaries:
- `src/server/domain/*`: Pure, testable engines (`fit-engine.ts`, `outfit-engine.ts`) with zero React or database imports.
- `src/server/services/*`: Database-backed domain services called by both Route Handlers and Server Components.
- `src/app/api/*`: Thin request-validation and HTTP-envelope adapters.

This organization allows an AI stylist or ML fit model to replace or augment a domain service later without rewriting routes or UI components.

## 2. How Lock & Remix Works (Deterministic, Non-AI)

1. Validate locked selections against hard constraints (active product, matching slot category, occasion compatibility, available stock for locked variant). If a locked item conflicts, return `CONFLICT` with the offending slot rather than silently unlocking or exceeding budget.
2. Filter eligible candidates per slot without premature truncation.
3. Enumerate all feasible `(TOP, BOTTOM, THIRD)` combinations whose total `pricePaise <= budgetPaise`.
4. Rank using an explicit compatibility table:
   - Color-family harmony pairs (max 12 pts)
   - Formality spread across slots (max 10 pts)
   - Pattern balance favoring at most one statement pattern (max 6 pts)
5. Tie-break deterministically: higher score → lower total price → lexicographical `topId|bottomId|thirdId` key.
6. Derive explanation strings directly from the rules that fired (never fabricated claims).
7. On Remix, exclude previously shown keys and cycle through distinct valid combinations while preserving locked slots.

## 3. How the Fit Heuristic & Confidence Score Work

All ease offsets, stretch penalties, and height/weight reference profiles in `src/server/domain/fit-engine.ts` are **demonstration assumptions**, not validated tailoring standards.

- **Measurement-based method** (`TOP` with `chestCm`, `BOTTOM` with `waistCm`/`hipCm`): Compares body measurement plus ease offset (from `preferredFit` and garment `cut`) against flat garment chart measurements. Under-sizing is penalized more heavily on non-stretch fabrics (`1.85x` for `NONE`, `1.05x` for `HIGH`). Capped at **85%** confidence.
- **Height/weight-only fallback**: Compares normalized distance to synthetic demo reference profiles with a preferred-fit weight shift (not BMI). Marked as a rough estimate and capped at **55%** confidence.
- **Confidence meaning**: A heuristic evidence score combining fit distance, separation from the second-best size, and measurement completeness. It is **not** a calibrated probability of correct fit.
- **Footwear & Accessories**: Footwear requires explicit UK shoe size (never inferred from weight). One-size accessories return `confidencePercent: null`.
- **Out-of-stock & Out-of-range**: Inventory never alters the size recommendation; inputs clearly outside the chart return `OUT_OF_RANGE` rather than forcing `S` or `XL`.

## 4. Server-Authoritative Pricing, Stock & Idempotent Checkout

- Money is stored strictly as integer `pricePaise`. Client drafts in `sessionStorage` store only IDs, locks, occasion, and budget — prices and stock are always rehydrated from PostgreSQL.
- Checkout runs inside a Prisma `Serializable` transaction:
  1. Inserts `(userId, idempotencyKey, requestFingerprint)` into `checkout_attempt` so concurrent duplicates collide cleanly at the DB level.
  2. Verifies `expectedCartVersion` and `expectedTotalPaise` so silent price/cart changes trigger a `409` review conflict.
  3. Decrements `product_variant.stockQuantity` in deterministic `variantId` order using conditional `updateMany({ where: { id, stockQuantity: { gte: qty } } })` backed by a SQL `CHECK ("stockQuantity" >= 0)` constraint.
  4. Persists immutable order-item snapshots (product name, brand, size, unit price) and clears the cart.
- Retrying a timed-out request with the same key returns the original order even after the cart was emptied; reusing the key with a different payload returns `409 IDEMPOTENCY_KEY_CONFLICT`.

## 5. What Real-World Validation Would Require Later

- Brand-specific measured garment tolerances and real fit-feedback calibration before presenting probabilities.
- Multi-instance Redis rate limiting and distributed observability.
- Real payment gateway webhooks, tax/GST invoicing, shipping carrier integration, and return-logistics workflows.
