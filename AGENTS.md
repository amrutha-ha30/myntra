# AGENTS.md — FitTogether Repository Guide

## Structure
- `src/app/`: Next.js App Router pages, loading/error boundaries, and thin API Route Handlers.
- `src/components/`: Modular UI (`ui/`, `catalog/`, `outfits/`, `fit/`, `cart/`, `orders/`, `insights/`).
- `src/lib/`: Environment validation, Prisma client, Better Auth config, session helpers, currency/API helpers.
- `src/server/domain/`: Pure, framework-free engines (`fit-engine.ts`, `outfit-engine.ts`).
- `src/server/services/`: Authoritative database-backed business services.
- `src/schemas/`: Shared Zod schemas and client draft schemas.
- `prisma/`: Schema, committed migrations, repeatable non-destructive seed script, and guarded demo reset.
- `tests/`: Unit tests (`tests/unit/`), DB integration tests (`tests/integration/`), Playwright E2E (`tests/e2e/`).

## Commands
- `npm run dev` — Start development server
- `npm run typecheck` — Generate Prisma client and run `tsc --noEmit`
- `npm run lint` — Run ESLint
- `npm run test:unit` — Run pure domain unit tests
- `npm run test:integration` — Run PostgreSQL integration tests (requires `TEST_DATABASE_URL`)
- `npm run build` — Production build
- `npm run test:e2e` — Run Playwright browser journeys
- `npm run db:seed` — Repeatable non-destructive seed

## Conventions
- Keep API responses in `{ data }` / `{ error: { code, message, fieldErrors } }`.
- Derive `userId` and `role` exclusively from the verified DB-backed session (`requireUser` / `requireAdmin`).
- Store money strictly as integer paise; never trust client-submitted prices or stock.
- Never add AI integrations or fake probability claims.
- Do not modify `prisma/migrations/` for already-applied migrations; add new migrations cleanly.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
