# Product Specification — FitTogether

## Objective

Solve two connected fashion-shopping problems in a single reliable journey:
1. Combining individual items into a complete 3-piece outfit within a target budget.
2. Choosing a size per product with transparent, rule-based explanations.

## Primary Demo Statement

> "I need an office outfit under ₹2,500. I like this shirt, so keep it and find matching pieces within my budget. Explain the recommended sizes. Let me save, share, and purchase the outfit."

## Mandatory Scope

- **A. Catalog & Filters**: Server-side search, category, occasion, integer-paise price range, in-stock size filter, sorting, pagination, URL-synced state, product detail pages with variant availability and size charts.
- **B. Outfit Builder, Saved Looks & Sharing**: `TOP` + `BOTTOM` + `THIRD` (`FOOTWEAR` or `ACCESSORY`), Lock & Remix deterministic engine, conflict/no-match reporting, draft persistence (`sessionStorage`, prices rehydrated server-side), saved outfits, idempotent bookmarking, public read-only sharing with safe projections and token revocation.
- **C. Size & Fit Advisor**: Measurement-based method (capped at 85%) and height/weight-only synthetic reference method (capped at 55%). Separate footwear UK handling, one-size accessory handling without fake percentages, out-of-range detection, out-of-stock preservation.
- **D. Commerce, Feedback & Insights**: Persistent cart, atomic 3-piece outfit add, mock checkout with DB-authoritative prices/stock, idempotent `CheckoutAttempt` records, immutable order-item snapshots, item-level fit feedback upserts, admin-only Store Insights dashboard with demo/live separation.

## Explicit Non-Goals

No LLMs/chat, embeddings, RAG, ML model training, virtual try-on, real payments, real shipping, social feeds, comments, or microservices.

## Key Acceptance Criteria

- Protected mutations require a verified session and same-origin headers.
- Client requests cannot assign `ADMIN`, submit authoritative prices, or bypass stock checks.
- Public shared outfit responses exclude owner email, fit profile, body measurements, and private selected sizes.
- Duplicate checkout requests with the same `(userId, idempotencyKey)` and payload return the original order without decrementing stock twice.
- Concurrent checkouts cannot drive `product_variant.stockQuantity` below `0` (enforced via conditional atomic update + SQL `CHECK` constraint).
- `NOT_TRIED` feedback responses are excluded from the reported sizing-issue share denominator.
