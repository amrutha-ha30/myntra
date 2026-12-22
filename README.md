# FitTogether

**A budget-aware outfit builder, honest size advisor, and virtual try-on storefront.**

Online fashion shopping usually breaks down at two moments: figuring out what actually pairs well together within a budget, and guessing whether a Medium will pull across your shoulders once it arrives.

FitTogether puts that whole loop into one storefront. You can lock a shirt you like, remix matching trousers and finishing pieces under a target budget, inspect measurement-backed size advice without inflated accuracy claims, preview outfits with FitVision AI, share the look via a public link, and walk all the way through mock checkout and post-delivery fit feedback.

> **The core demo scenario:** "I need an office outfit under INR 2,500. I like this shirt, so keep it and find matching pieces within my budget. Explain the recommended sizes. Let me save, share, and purchase the outfit."

---

## Inside the App

All screenshots below come straight from running the Next.js app locally against PostgreSQL.

### Storefront Home

The landing page drops you right into the main demo flow: one click opens the outfit builder for an Office look under INR 2,500 with Kora Thread's Crisp White Poplin Shirt already locked in, alongside occasion entry points and featured shared looks.

![FitTogether Storefront Home](https://raw.githubusercontent.com/aviralkaush-debug/myntra/assets/01-home-storefront.png)

### Catalog and Filters

Catalog filtering runs against PostgreSQL on the server across category, occasion, active in-stock sizes, integer-paise price bounds, sort order, and debounced search. Filter state lives in the URL, so filtered views stay shareable and survive refreshes.

![Interactive Catalog and Filters](https://raw.githubusercontent.com/aviralkaush-debug/myntra/assets/02-catalog-filters.png)

### Lock and Remix Outfit Builder

Outfits have three slots: Top, Bottom, and a Third Piece (Footwear or Accessory). Lock whatever you want to keep and click **Lock & Remix**. The engine checks hard constraints first, skips out-of-stock variants, ranks valid combinations by color-family harmony, formality spread, and pattern balance, and explains why each pairing works. If a budget cannot be met, it returns a clear conflict message and concrete suggestions rather than silently unlocking items or breaking your budget.

![Lock and Remix Outfit Builder](https://raw.githubusercontent.com/aviralkaush-debug/myntra/assets/03-outfit-builder-remix.png)

### Size and Fit Advisor

We deliberately avoided black-box fit claims here. When you enter chest, waist, or hip measurements, the advisor compares them against the product's garment chart after applying cut/fit ease offsets and fabric-stretch tightness penalties, capping heuristic confidence at 85%. If you only provide height and weight, it falls back to a rough estimate capped at 55%. Out-of-stock sizes never distort the recommendation, and footwear requires an explicit UK shoe size instead of guessing from weight.

![Product Detail and Size and Fit Advisor](https://raw.githubusercontent.com/aviralkaush-debug/myntra/assets/04-size-fit-advisor.png)

### FitVision AI: Personalized Outfit Picks

FitVision pairs optional body proportion ratios with your fit preference, occasion, budget, and preferred colors to rank three complete outfits pulled directly from in-stock database inventory.

![FitVision AI Recommendations](https://raw.githubusercontent.com/aviralkaush-debug/myntra/assets/05-fitvision-recommendations.png)

### FitVision AI: Virtual Try-On Studio

Pose landmark detection (`@mediapipe/tasks-vision`) runs locally inside your browser so uploaded photos are never saved on our servers. From there, virtual try-on connects server-side to free Hugging Face ZeroGPU Spaces — `amna-mumtaz/fastfit` (`FastFit-MR-1024`) for multi-piece TOP + BOTTOM + FOOTWEAR outfits and `yisol/IDM-VTON` for quick upper-body previews (shown above generating a real try-on on the built-in demo model).

![FitVision AI Virtual Try-On Studio](https://raw.githubusercontent.com/aviralkaush-debug/myntra/assets/06-fitvision-tryon.png)

### Public Shareable Looks

Saving a look lets you toggle a revocable `shareToken` link at `/looks/[shareToken]`. Anyone opening that link in an incognito window sees the pieces, style notes, and combined price — with the owner's email, fit profile, body measurements, and private sizes stripped out — and can click **Customize this look** to fork it into their own builder draft.

![Public Shared Look View](https://raw.githubusercontent.com/aviralkaush-debug/myntra/assets/07-shared-look.png)

### Store Insights Dashboard

After a mock order, shoppers can submit item-level fit feedback (`JUST_RIGHT`, `TOO_TIGHT`, `TOO_LOOSE`, `TOO_SHORT`, `TOO_LONG`, or `NOT_TRIED`) and whether they would return it. Store Insights pulls those responses together with saved-outfit rankings, excludes `NOT_TRIED` from sizing-issue denominators, and includes an **Include demo data** toggle so judges can separate seeded history from live session feedback.

![Admin Store Insights Dashboard](https://raw.githubusercontent.com/aviralkaush-debug/myntra/assets/08-store-insights.png)

---

## Architecture Highlights

- **Pure domain engines separated from Next.js and DB code**: `src/server/domain/` holds framework-free logic for the Lock & Remix engine (`outfit-engine.ts`), Size & Fit Advisor (`fit-engine.ts`), and FitVision ranking (`fitvision-engine.ts`), keeping everything straightforward to unit-test.
- **Server-authoritative pricing and stock**: All currency lives as integer paise (`pricePaise`). Unsaved drafts in `sessionStorage` only store product IDs, locks, occasion, and budget; prices and stock always rehydrate from PostgreSQL.
- **Transactional mock checkout**: `/api/checkout` runs inside a Prisma `Serializable` transaction with a persistent `CheckoutAttempt` idempotency table, optimistic `expectedCartVersion` checks, and deterministic `variantId`-ordered conditional stock updates (`stockQuantity >= qty`) backed by a SQL `CHECK ("stockQuantity" >= 0)` constraint. Retrying a timed-out checkout returns the original order instead of double-decrementing stock.
- **Demo Guest Mode vs strict auth**: By default, unauthenticated visitors fall back to a demo guest profile so judges can explore every page immediately. Setting `DISABLE_DEMO_GUEST_MODE="true"` enforces strict Better Auth cookie sessions and admin-only role gating on `/insights`.

---

## Tech Stack

| Area | Stack |
|------|-------|
| App & UI | Next.js 16.5.3 (App Router, Turbopack), React 19.3.1, TypeScript 5.9, Tailwind CSS 4, Radix UI, Lucide Icons |
| State & Forms | TanStack Query v5, React Hook Form, Zod v4 |
| Database | PostgreSQL 16, Prisma 7.10.1 (`@prisma/adapter-pg`) |
| Auth | Better Auth 1.7.31 (`@better-auth/prisma-adapter`) with DB-backed sessions and `CUSTOMER` / `ADMIN` roles |
| Vision & Try-On | `@mediapipe/tasks-vision` (browser WASM/WebGL), `@gradio/client` (Hugging Face ZeroGPU) |
| Tests & Infra | Vitest 5.1, Playwright 1.66, ESLint 9, Docker Compose, GitHub Actions |

---

## Project Layout

```text
FitTogether/
|-- .github/workflows/ci.yml        # CI: typecheck, lint, unit, migration+seed, integration, build
|-- docs/
|   |-- api.md                      # API envelope and endpoint reference
|   |-- decisions.md                # Architecture and engine tradeoff notes
|   |-- demo.md                     # 3-minute judge script
|   |-- spec.md                     # Product requirements and acceptance checks
|   `-- screenshots/                # Local screenshot captures
|-- prisma/
|   |-- migrations/                 # Committed PostgreSQL migrations
|   |-- schema.prisma               # Users, products, size charts, outfits, cart, orders, feedback
|   |-- seed-data.ts                # 6 size charts and 48 curated products across 8 brands
|   |-- seed.ts                     # Idempotent, non-destructive seed script
|   `-- reset-demo.ts               # Guarded local reset helper
|-- public/
|   |-- demo/virtual-tryon-model.png
|   `-- products/*.svg              # Dependency-free garment vector artwork
|-- scripts/
|   `-- generate-product-images.mjs
|-- src/
|   |-- app/                        # Pages, error/loading boundaries, API route handlers
|   |-- components/                 # Modular UI (auth, cart, catalog, fit, fitvision, insights, orders, outfits)
|   |-- lib/                        # Auth, Prisma client, session, currency, rate limit, pose/try-on utils
|   |-- schemas/                    # Shared Zod schemas
|   `-- server/
|       |-- domain/                 # Pure fit, outfit, and fitvision engines
|       `-- services/               # Database services and ZeroGPU try-on orchestration
|-- tests/
|   |-- unit/                       # Pure engine & capability tests
|   |-- integration/                # PostgreSQL transaction & constraint tests
|   `-- e2e/                        # Playwright desktop and 360px mobile flows
|-- docker-compose.yml
`-- package.json
```

---

## API Overview

Every endpoint uses the same JSON envelope: `{ "data": ... }` on success, or `{ "error": { "code", "message", "fieldErrors" } }` on failure.

| Route | Access | What it does |
|-------|--------|--------------|
| `GET/POST /api/auth/[...all]` | Public | Better Auth sign-up, sign-in, sign-out, and session |
| `GET /api/me`, `PATCH /api/me/profile` | Auth | Current user, cart count, and fit profile updates |
| `GET /api/products`, `GET /api/products/[id]` | Public | Catalog search/filtering and product detail with size charts |
| `POST /api/fit/recommend` | Public | Size and fit recommendation with confidence score |
| `POST /api/outfits/suggest` | Public (rate-limited) | Lock & Remix deterministic outfit suggestions |
| `GET/POST /api/outfits`, `GET/PATCH/DELETE /api/outfits/[id]` | Auth | Saved outfits CRUD |
| `POST/DELETE /api/outfits/[id]/save` | Auth | Idempotent lookbook bookmarking |
| `POST/DELETE /api/outfits/[id]/share` | Auth (owner) | Create or revoke a public `shareToken` |
| `GET /api/shared-outfits/[token]` | Public | Safe shared outfit view without owner PII or private sizes |
| `GET /api/cart`, `POST/PATCH/DELETE /api/cart/items` | Auth | Persistent cart line items |
| `POST /api/cart/outfit` | Auth | Atomic 3-piece outfit add to cart |
| `POST /api/checkout` | Auth | Idempotent serializable mock checkout |
| `GET /api/orders`, `GET /api/orders/[id]` | Auth | Order history and immutable order snapshots |
| `PUT /api/order-items/[id]/feedback` | Auth (owner) | Submit or update item fit feedback |
| `GET /api/insights` | Admin (or Demo Guest Mode) | Store insights aggregated from PostgreSQL |
| `POST /api/fitvision/recommend` | Public | FitVision AI 3-piece outfit ranking |
| `GET/POST /api/fitvision/tryon`, `POST /api/fitvision/tryon/outfit` | Public | Hugging Face ZeroGPU try-on status and image generation |

---

## Running Locally

You will need **Node.js 22+** and either **Docker Desktop** (for local PostgreSQL) or any PostgreSQL 16 instance (such as Neon).

1. Install packages:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env` and fill in your values:

   ```bash
   cp .env.example .env
   ```

   - `DATABASE_URL` and `TEST_DATABASE_URL` — PostgreSQL connection strings.
   - `BETTER_AUTH_SECRET` — Any random string at least 32 characters long.
   - `BETTER_AUTH_URL` / `NEXT_PUBLIC_APP_URL` — `http://localhost:3000` for local dev.
   - `HF_TOKEN` *(optional)* — A free Hugging Face read token if you want higher daily ZeroGPU quota for FitVision try-on.
   - `DISABLE_DEMO_GUEST_MODE` *(optional)* — Set to `"true"` to turn off automatic demo guest fallback and require explicit sign-in everywhere.

3. Start PostgreSQL (if using Docker):

   ```bash
   npm run db:up
   ```

4. Run migrations and seed the catalog, size charts, demo outfits, and historical demo feedback:

   ```bash
   npx prisma migrate deploy
   npm run db:seed
   ```

   `npm run db:seed` is non-destructive and safe to re-run — it preserves live variant stock and any outfits, orders, or feedback you created.

5. Start the dev server:

   ```bash
   npm run dev
   ```

   Visit `http://localhost:3000`.

---

## Demo Accounts and 3-Minute Walkthrough

Seeded accounts come from `.env` (`DEMO_CUSTOMER_*` and `DEMO_ADMIN_*`):

| Role | Email | Password |
|------|-------|----------|
| Customer | `customer@fittogether.demo` | `CustomerDemo!2026` |
| Admin | `admin@fittogether.demo` | `AdminDemo!2026` |

To walk through the full flow quickly:

1. From `/`, click **Launch Office Demo in Builder** (`occasion=OFFICE`, `budget=2500`, shirt locked).
2. Click **Complete My Look** / **Lock & Remix** to cycle valid outfits under budget. Drop the budget to `1000` to see the honest conflict diagnostic, then set it back to `2500`.
3. Open **Check fit** on the shirt (or visit `/products/kora-crisp-white-poplin-shirt`), enter height `175`, weight `70`, fit `Regular`, chest `96`, and run **Calculate Fit Estimate**.
4. Visit `/fitvision`, generate 3 personalized outfits, and test **Try On TOP Only** or **Generate Full Outfit Try-On** with the built-in demo model.
5. Save the outfit, copy its share link, and open `/looks/[shareToken]` in an incognito window to verify private fields are hidden.
6. Add the outfit to cart, complete mock checkout, submit `TOO_TIGHT` feedback with return intent on `/orders/[id]`, and toggle **Include demo data** on `/insights` to see the live record isolated from seeded history.

---

## Scripts and Checks

```bash
npm run typecheck         # prisma generate && tsc --noEmit
npm run lint              # eslint
npm run test:unit         # Vitest unit suites (fit, outfit, fitvision engines)
npm run test:integration  # PostgreSQL transaction & constraint tests (uses TEST_DATABASE_URL)
npm run build             # Next.js production build
npm run test:e2e          # Playwright desktop & 360px mobile tests
```

---

## What Is Mocked / Current Limits

- **Prototype fit math**: Ease values, stretch multipliers, and reference height/weight tables are demonstration heuristics, not calibrated retail fit probabilities.
- **Mock commerce**: Checkout records orders and decrements real DB inventory, but collects no card details, charges zero shipping, and unlocks feedback immediately without a real carrier.
- **Upstream ZeroGPU queues**: FitVision virtual try-on depends on free public Hugging Face ZeroGPU Spaces (`amna-mumtaz/fastfit` and `yisol/IDM-VTON`), so generation speed and availability depend on upstream queue load and daily quotas.
- **Single-instance rate limiting**: `/api/outfits/suggest` uses an in-memory map for rate limiting; multi-instance production hosting would swap that for Redis.

---

## Local Documentation Files

- `docs/spec.md` — Product specification
- `docs/api.md` — API contracts
- `docs/decisions.md` — Architecture decisions
- `docs/demo.md` — 3-minute demo script
