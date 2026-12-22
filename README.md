# FitTogether

A Myntra is -inspired clothing storefront built with Next.js, TypeScript, and PostgreSQL. It focuses on putting together full outfits inside a budget, estimating garment sizes from measurements instead of guessing, coordinating group looks with friends or family, and previewing outfits on a photos.

## Screenshots

### Home
![Home page](docs/screenshots/home.png)

### Catalog
![Catalog page with server-side filters](docs/screenshots/catalog.png)

### Outfit Builder
![Outfit Builder with locked top and budget remaining](docs/screenshots/builder.png)

### Product Detail & Size Advisor
![Product page with size chart and fit advisor](docs/screenshots/product.png)

### FitVision
![FitVision photo upload and styling preferences](docs/screenshots/fitvision.png)

### Squad Room
![Squad Room creation and invite code join](docs/screenshots/squad.png)

## What is inside

- **Catalog (`/catalog`, `/products/[slug]`)**: Server-side PostgreSQL filtering by section (`Men`, `Women`, `Kids`, `Unisex`), category, occasion, price range (stored in integer paise), in-stock size, and search text. State stays synced with the URL so filtered links can be shared.
- **Outfit Builder (`/builder`, `/lookbook`, `/looks/[shareToken]`)**: Three-slot builder (`Top`, `Bottom`, and either `Footwear` or `Accessory`). You can lock any item and let the rule-based engine fill the remaining slots under your budget. Outfits can be saved to your account, bookmarked, and shared through read-only public links that can be revoked later.
- **Size & Fit Advisor**: Deterministic sizing on product pages and in the builder. When body measurements are given, it compares them against the garment chart with ease and stretch adjustments (capped at 85% prototype confidence). When only height and weight are given, it falls back to a synthetic reference table (capped at 55%). Shoes use explicit UK sizes, and one-size accessories skip confidence numbers.
- **FitVision (`/fitvision`)**: Upload a full-body photo for client-side pose estimation using MediaPipe Pose (photos are processed in the browser and not saved to the server). Combines those proportions with your budget, fit preference, and color choices to pull matching pieces from the catalog. Virtual try-on uses optional Hugging Face Gradio Spaces (`yisol/IDM-VTON` and `amna-mumtaz/fastfit`) when configured.
- **Squad Room (`/squad`, `/squad/[code]`)**: Create a room for an event, pick a color palette, and share the invite code or QR code. Each member joins with their own budget and fit details, and the room scores overall palette harmony.
- **Cart, Checkout & Insights (`/cart`, `/checkout`, `/orders`, `/orders/[id]`, `/insights`)**: Persistent PostgreSQL cart with one-click 3-piece outfit add, mock checkout with atomic stock updates and idempotency keys, saved order snapshots, post-delivery fit feedback per item, and an admin-only insights page separating demo data from live entries.

## Tech stack

- Next.js 16 (App Router) and TypeScript
- Tailwind CSS 4, Radix UI primitives, Lucide icons
- TanStack Query v5, React Hook Form, Zod v4
- PostgreSQL 16 and Prisma 7 (`@prisma/adapter-pg`)
- Better Auth (email/password, cookie sessions, server-assigned `CUSTOMER` and `ADMIN` roles)
- MediaPipe Tasks Vision (browser pose detection) and optional Gradio Client for virtual try-on
- Vitest (unit and DB integration tests) and Playwright (end-to-end tests)

## Running locally

1. Install packages:

   ```bash
   npm install
   ```

2. Copy the example environment file:

   ```bash
   cp .env.example .env
   ```

   Update `DATABASE_URL`, `TEST_DATABASE_URL`, and `BETTER_AUTH_SECRET` (at least 32 random characters). Add `HF_TOKEN` only if you want higher daily quota on the optional Hugging Face virtual try-on Spaces.

3. Start PostgreSQL:

   ```bash
   npm run db:up
   ```

   If you already have PostgreSQL running locally instead of Docker, create `fittogether` and `fittogether_test` databases and point `DATABASE_URL` and `TEST_DATABASE_URL` to them.

4. Apply migrations and seed the catalog:

   ```bash
   npx prisma migrate deploy
   npm run db:seed
   ```

   The seed script is repeatable and leaves user-created outfits, orders, and feedback intact.

5. Start the dev server:

   ```bash
   npm run dev
   ```

   Open `http://localhost:3000`.

## Demo accounts

Running `npm run db:seed` creates two local accounts from your `.env` values:

| Role | Email env var | Password env var | Example default |
| --- | --- | --- | --- |
| Customer | `DEMO_CUSTOMER_EMAIL` | `DEMO_CUSTOMER_PASSWORD` | `customer@fittogether.demo` / `CustomerDemo!2026` |
| Admin | `DEMO_ADMIN_EMAIL` | `DEMO_ADMIN_PASSWORD` | `admin@fittogether.demo` / `AdminDemo!2026` |

Change these before deploying or sharing an instance.

## Scripts

```bash
npm run typecheck         # prisma generate && tsc --noEmit
npm run lint              # eslint
npm run test:unit         # unit tests for fit and outfit engines
npm run test:integration  # PostgreSQL tests (uses TEST_DATABASE_URL)
npm run build             # production build
npm run test:e2e          # Playwright tests
```

## Notes and limitations

- The fit advisor uses synthetic garment ease values and height/weight reference tables for the demo. Confidence numbers are not real-world probability predictions.
- Checkout is mocked: no card details are collected, shipping is free, and fit feedback is available immediately after placing an order.
- Rate limiting in `src/lib/rate-limit.ts` is stored in memory, which only works for a single process.
- Virtual try-on calls free public Hugging Face ZeroGPU Spaces, so response times and daily limits depend on those Spacess.

## Other docs

- [Product specification](docs/spec.md)
- [API contracts](docs/api.md)
- [Architecture decisions](docs/decisions.md)
- [Demo script](docs/demo.md)
