# API Contracts — FitTogether

All application endpoints use a consistent JSON envelope:

Success:
```json
{ "data": { ... } }
```

Error:
```json
{
  "error": {
    "code": "STABLE_ERROR_CODE",
    "message": "Readable explanation",
    "fieldErrors": { "field": ["Reason"] }
  }
}
```

Cookie-authenticated mutations enforce same-origin checks (`assertSameOrigin`).

---

## Auth & Profile

- `GET/POST /api/auth/[...all]` — Better Auth handler (email/password sign-up, sign-in, sign-out, session).
- `GET /api/me` *(Auth)* — Returns current user, role, saved fit profile, and cart item count.
- `PATCH /api/me/profile` *(Auth)* — Updates `name` and/or `fitProfile`. Role changes are ignored server-side.

## Catalog

- `GET /api/products` *(Public)* — Query params: `q`, `category`, `occasion`, `size`, `minPrice` (paise), `maxPrice` (paise), `sort` (`recommended` | `price_asc` | `price_desc` | `newest`), `page`, `pageSize` (max 48).
- `GET /api/products/[id]` *(Public)* — Accepts product `id` or `slug`. Includes variants and size chart rows.

## Size & Fit Advisor

- `POST /api/fit/recommend` *(Public)* — Body: `{ productId, heightCm?, weightKg?, preferredFit, chestCm?, waistCm?, hipCm?, usualShoeSize? }`. Returns `{ recommendedSize, adjacentAlternative, confidencePercent, method, isRoughEstimate, isOutOfStock, isOutsideChartRange, explanation, missingInformation, details }`.

## Outfits, Lock & Remix, Sharing

- `POST /api/outfits/suggest` *(Public, rate-limited)* — Body: `{ occasion, budgetPaise, thirdSlotType, currentItems[], excludedCombinationKeys[], mode: "INITIAL" | "REMIX" }`. Returns `{ status: "MATCH" | "ONLY_CURRENT_VALID" | "CONFLICT" | "NO_MATCH", items, totalPricePaise, remainingBudgetPaise, explanations, conflictSlot, suggestions }`.
- `GET /api/outfits` *(Auth)* — Returns `{ created: OutfitDTO[], bookmarked: OutfitDTO[] }`.
- `POST /api/outfits` *(Auth)* — Creates a named 3-piece outfit and creator `OutfitSave` record.
- `GET /api/outfits/[id]` *(Auth)* — Owner or shared outfit read.
- `PATCH /api/outfits/[id]` *(Auth, owner only)* — Updates outfit metadata or slot items.
- `DELETE /api/outfits/[id]` *(Auth, owner only)* — Soft-deletes outfit and revokes sharing.
- `POST /api/outfits/[id]/save` *(Auth)* — Idempotent bookmark (`unique(userId, outfitId)`).
- `DELETE /api/outfits/[id]/save` *(Auth)* — Removes bookmark.
- `POST /api/outfits/[id]/share` *(Auth, owner only)* — Enables sharing and generates an opaque `shareToken` (fresh token on re-enable).
- `DELETE /api/outfits/[id]/share` *(Auth, owner only)* — Disables sharing and clears `shareToken`.
- `GET /api/shared-outfits/[token]` *(Public)* — Safe public projection without owner PII, measurements, or private selected sizes.

## Cart & Mock Checkout

- `GET /api/cart` *(Auth)* — Returns authoritative cart with live prices, stock warnings, and `version`.
- `POST /api/cart/items` *(Auth)* — Adds/merges a single variant line (max 10/line).
- `POST /api/cart/outfit` *(Auth)* — Atomic batch add for all 3 outfit slots; rolls back completely if any item is invalid or out of stock.
- `PATCH /api/cart/items/[id]` *(Auth)* — Updates line quantity (1..10).
- `DELETE /api/cart/items/[id]` *(Auth)* — Removes line.
- `POST /api/checkout` *(Auth)* — Body: `{ expectedCartVersion, expectedTotalPaise, idempotencyKey, shippingName, shippingCity, shippingNote? }`. Returns `{ order, idempotentReplay }`. Uses Serializable transaction, ordered conditional stock decrement, and persistent `CheckoutAttempt`.

## Orders & Feedback

- `GET /api/orders` *(Auth)* — Current user's order history.
- `GET /api/orders/[id]` *(Auth, owner only)* — Order details with immutable snapshots and item feedback.
- `PUT /api/order-items/[id]/feedback` *(Auth, owner only)* — Upserts `{ fitOutcome, wouldReturn, returnReason?, comment? }`.

## Store Insights

- `GET /api/insights?includeDemoData=true|false` *(Admin only — 403 for customers)* — Aggregated outfit saves, sizing issue counts by product and category, summary shares, and recent feedback without unnecessary PII.
