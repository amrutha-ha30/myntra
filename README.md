# FitTogether — Smart Outfit Builder and Size-Confidence Storefront

FitTogether is a Myntra-inspired hackathon storefront built to solve two connected fashion-shopping problems in a single reliable journey:

1. Combining individual items into a complete outfit within a target budget.
2. Choosing the right size with clarity via a rule-based Size and Fit Advisor backed by garment measurements and honest prototype confidence scores.

Demo statement:

> I need an office outfit under 2500 rupees. I like this shirt, so keep it and find matching pieces within my budget. Explain the recommended sizes. Let me save, share, and purchase the outfit.

Built in 24 hours with zero AI dependencies. Deterministic Lock and Remix outfit engine plus a transparent, capped-confidence fit heuristic that judges can verify live.

## Screenshots

Virtual try-on model preview featured in the demo flow:

![Virtual try-on model preview](public/demo/virtual-tryon-model.png)

Product catalog imagery rendered server-side with SVGs:

![Kora Crisp White Poplin Office Shirt](public/products/kora-crisp-white-poplin-shirt.svg)
![Indiloom Ivory Embroidered Kurta](public/products/indiloom-ivory-embroidered-kurta.svg)
![Stratum Navy Oxford Button Down](public/products/stratum-navy-oxford-button-down.svg)

## Problem Statement

Online fashion shoppers frequently hesitate before purchasing—or end up returning orders—because they do not know which items pair well together or which size will actually fit them comfortably. Existing tools either require AI black boxes that cannot be explained to judges or lack a complete end-to-end flow from discovery to checkout.

FitTogether addresses both problems without any AI dependencies, keeping every recommendation explainable and verifiable during a live demo.

## Hackathon Highlights

- Lock and Remix deterministic outfit builder: keep one item locked, swap the rest within budget, cycle through valid alternatives with rule-derived explanations.
- Rule-based Size and Fit Advisor: measurement-based recommendations capped at 85 percent confidence, height/weight-only estimates capped at 55 percent, with honest out-of-range and out-of-stock handling.
- Public shareable outfits: save looks, generate revocable share tokens, open shared outfits in incognito windows without exposing owner PII.
- Transactional mock checkout: Serializable database transaction with idempotency keys, conditional atomic stock decrement, and immutable order-item snapshots.
- Admin Store Insights: post-order fit feedback loop feeding an admin dashboard with demo/live data separation.
- Mobile-first responsive interface: Tailwind CSS design system with filter drawer, active filter chips, size charts, and effortless commerce ergonomics from catalog to mock checkout.

## Tech Stack

| Layer | Technology |
|-------|------------|
| Framework | Next.js 16 App Router, TypeScript strict mode |
| Styling and UI | Tailwind CSS 4, Radix/shadcn-style primitives, Lucide icons |
| State and Forms | TanStack Query v5, Zod v4, React Hook Form |
| Database | PostgreSQL 16 with Prisma 7.10.1 |
| Authentication | Better Auth 1.7.31, cookie sessions, server-assigned CUSTOMER and ADMIN roles |
| Testing | Vitest 5, Playwright 1.66 |
| Deployment | Docker Compose, Vercel-ready |

## Features

### Module A: Interactive Catalog and Filters

- Server-side PostgreSQL filtering by category, occasion, min/max price in integer paise, in-stock size, and search query.
- Sorting by recommended, price ascending, price descending, and newest.
- Pagination with URL-synced state so filter results are shareable.
- Debounced search with AbortController, active filter chips, and mobile filter drawer.
- Product detail pages with variant availability and size charts.
- Explicit size selection on every product.

### Module B: Outfit Builder, Saved Looks, and Sharing

- Three required slots: TOP, BOTTOM, and THIRD (FOOTWEAR or ACCESSORY).
- Lock and Remix deterministic combination engine that keeps locked items fixed while cycling valid alternatives.
- Conflict and no-match diagnostics with concrete suggestions when budget or stock constraints cannot be satisfied.
- sessionStorage draft persistence rehydrated from server prices on return.
- PostgreSQL persistence for saved outfits and bookmarks.
- Idempotent bookmarking protected by unique user and outfit constraints.
- Public read-only sharing with safe projections that exclude owner email, fit profile, body measurements, and private selected sizes.
- Revocable share tokens generated fresh on re-enable.

### Module C: Rule-Based Size and Fit Advisor

- Measurement-based method using garment measurements plus ease offset and stretch penalty, capped at 85 percent confidence.
- Height/weight-only synthetic reference fallback marked as a rough estimate, capped at 55 percent confidence.
- Out-of-stock preservation: inventory never alters the size recommendation.
- Adjacent-size ambiguity handling and out-of-range detection instead of forcing S or XL.
- Explicit UK shoe sizes never inferred from weight.
- One-size accessories return null confidence with no fabricated percentages.
- Honest prototype confidence disclosure on every recommendation.

### Module D: Cart, Mock Checkout, Fit Feedback, and Store Insights

- PostgreSQL cart with atomic three-piece outfit add that rolls back completely if any item is invalid or out of stock.
- Transactional mock checkout with conditional atomic stock decrement and DB-backed idempotency keys.
- Serializable transaction prevents concurrent checkouts from driving stock below zero.
- Immutable order-item snapshots preserving product name, brand, size, and unit price.
- Simulated post-delivery fit feedback upserted per order item.
- Admin-only Store Insights dashboard with demo/live data separation toggle.

## Project Structure

```
FitTogether/
├── src/app/              # Next.js App Router pages and API Route Handlers
├── src/components/       # Reusable UI components (catalog, outfits, fit, cart, orders, insights)
├── src/lib/              # Prisma client, Better Auth config, currency and API helpers
├── src/server/domain/    # Pure domain engines (fit-engine, outfit-engine)
├── src/server/services/  # Database-backed domain services
├── prisma/               # Schema, migrations, seed script, demo reset
├── tests/                # Unit, integration, and Playwright E2E tests
├── docs/                 # Specification, API contracts, architecture decisions, demo script
├── public/               # Static assets (product SVGs, demo imagery)
├── .env.example          # Environment variable template
├── package.json          # Dependencies and scripts
└── README.md
```

## API Contracts

All endpoints use a consistent JSON envelope:

Success: `{ "data": { ... } }`

Error: `{ "error": { "code": "...", "message": "...", "fieldErrors": {} } }`

Key endpoints:

- GET/POST /api/auth/[...all] — Better Auth sign-up, sign-in, sign-out, and session.
- GET /api/me — Current user, role, saved fit profile, and cart item count.
- GET /api/products — Public catalog with search, category, occasion, price range, size, sort, and pagination.
- GET /api/products/[id] — Product detail with variants and size chart rows.
- POST /api/fit/recommend — Public size and fit recommendation.
- POST /api/outfits/suggest — Public rate-locked Lock and Remix suggestion.
- GET/POST/PATCH/DELETE /api/outfits — Auth-protected outfit CRUD.
- POST/DELETE /api/outfits/[id]/share — Share token generation and revocation.
- GET /api/shared-outfits/[token] — Public read-only safe projection.
- GET/POST/PATCH/DELETE /api/cart and /api/cart/items — Cart management.
- POST /api/cart/outfit — Atomic three-piece outfit add.
- POST /api/checkout — Transactional mock checkout with idempotency.
- GET /api/orders and /api/orders/[id] — Order history and details.
- PUT /api/order-items/[id]/feedback — Fit feedback upsert.
- GET /api/insights — Admin-only store insights with demo/live toggle.

## Local Setup

1. Install dependencies:

```bash
npm install
```

2. Configure environment:

```bash
cp .env.example .env
```

Set `DATABASE_URL`, `TEST_DATABASE_URL`, and `BETTER_AUTH_SECRET` (at least 32 random characters). Optional demo account environment variables are also supported.

3. Start PostgreSQL via Docker Compose or your own managed/local PostgreSQL instance:

```bash
npm run db:up
```

Create two databases, `fittogether` and `fittogether_test`, if not using Docker.

4. Apply committed migrations and seed demo data:

```bash
npx prisma migrate deploy
npm run db:seed
```

The seed script is repeatable and non-destructive. It will not overwrite live inventory or delete user-created outfits, orders, or feedback.

5. Run the development server:

```bash
npm run dev
```

Open `http://localhost:3000`.

## Demo Accounts

Demo accounts are created by `npm run db:seed` using environment variables, never hardcoded as production secrets.

| Role | Env Email Var | Env Password Var | Default Local Example |
|------|---------------|------------------|-----------------------|
| Customer | DEMO_CUSTOMER_EMAIL | DEMO_CUSTOMER_PASSWORD | customer@fittogether.demo / CustomerDemo!2026 |
| Admin | DEMO_ADMIN_EMAIL | DEMO_ADMIN_PASSWORD | admin@fittogether.demo / AdminDemo!2026 |

Change these in `.env` before sharing or deploying any environment. Roles are assigned strictly server-side.

## 3-Minute Demo Script

Prerequisites: database migrated and seeded, app running at `http://localhost:3000`, and two browser windows or one normal plus one incognito window.

### 1. Storefront and Office Demo Entry

Open the home page and click Launch Office Demo in Builder. The URL pre-loads occasion OFFICE, budget 2500, and locks the Kora Thread Crisp White Poplin Office Shirt at 799 rupees.

### 2. Lock and Remix Within Budget

Click Complete My Look or Lock and Remix. Show the combined total staying under 2500 rupees, the remaining budget badge, and the rule-derived explanations. Click Lock and Remix again to cycle to a distinct valid alternative while the locked shirt stays unchanged. Optionally lower the budget to 1000 to demonstrate the honest CONFLICT or NO_MATCH diagnostic with concrete suggestions, then restore to 2500.

### 3. Size and Fit Advisor

Click Check fit on the shirt. Enter height 175, weight 70, preferred fit Regular, and chest 96, then click Calculate Fit Estimate. Point out the measurement-based recommendation, the confidence score cap disclosure, and click Use Size. Show the Sky Pinstripe Shirt product page where recommended size M is out of stock, with the recommendation preserved honestly.

### 4. Save and Public Share

Click Save Look, signing in as the customer demo account if needed. Name it Office Demo Look and save to the lookbook. Click Share, copy the link, and open it in an incognito or guest browser window. Confirm no owner email, fit profile, or private sizes appear, then click Customize this look to create a personal draft without editing the owner's look.

### 5. Cart, Mock Checkout, and Fit Feedback

Back in the signed-in customer window, select sizes for all three pieces in the builder and click Add Look to Cart. Open the cart, proceed to Mock Checkout, and place the mock order. Click View Order and Submit Fit Feedback, then submit TOO_TIGHT with Would return set to Yes and reason SIZE on the shirt.

### 6. Admin Store Insights

Sign in as the admin demo account and open Store Insights. Toggle Include demo data off to isolate the brand-new live feedback record, then turn it back on to show combined historical and live counts.

## Verification Commands

```bash
npm run typecheck         # prisma generate && tsc --noEmit
npm run lint              # eslint
npm run test:unit         # pure fit engine and outfit engine domain tests
npm run test:integration  # DB constraint and flow tests using TEST_DATABASE_URL
npm run build             # production build
npm run test:e2e          # Playwright desktop and 360px mobile journeys
```

## Known Limitations

- Prototype fit model: ease values, reference height/weight profiles, and confidence coefficients are synthetic demonstration assumptions, not calibrated probabilities of fit.
- Mock commerce: checkout collects no card details, charges free shipping, and simulates immediate post-delivery feedback without shipping carriers.
- Process-local rate limiting uses an in-memory map suitable for single-instance demos; swap for Redis or Upstash in multi-instance production.
- No AI features by design: no LLMs, embeddings, RAG, or automatic model retraining.

## Documentation

- Product Specification: docs/spec.md
- API Contracts: docs/api.md
- Architecture and Engineering Decisions: docs/decisions.md
- 3-Minute Demo Script: docs/demo.md

## Hackathon Pitch Talking Points

Frontend and Interface: Responsive Next.js interface with Tailwind CSS, fluid interactions, and a customer-facing journey judges can test live. The Lock and Remix builder gives shoppers instant, budget-compliant outfit combinations without page reloads.

Backend and APIs: Node.js route handlers, Python-compatible fit logic, PostgreSQL with Prisma, and sub-second database queries. REST endpoints with consistent JSON envelopes and cookie-authenticated mutations.

AI and ML: By design, no black-box models. The fit advisor is rule-based with transparent, capped confidence scores so judges can verify every recommendation instead of trusting unexplained probabilities.

UI and UX Product Design: Figma-informed design system with mobile filter drawer, active filter chips, size charts, and effortless commerce ergonomics from catalog to mock checkout.

Cloud QA and Pitch: Docker Compose for PostgreSQL, Vitest and Playwright test suites, and a rehearsed three-minute demo script that walks judges through the full journey from discovery to checkout.

## License

This project is built for hackathon demonstration purposes.

---
Prepared for the Myntra Hackathon 2026
