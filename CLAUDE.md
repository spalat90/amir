# CLAUDE.md

@AGENTS.md

## Overview

**AMIR**: a stock manager for a perfume seller on Mercado Libre. It keeps products (one per
presentation, with the listing's photo) and their physical stock, records every stock change as an
auditable movement, and syncs with Mercado Libre: each listing shows one unit while bottles
remain; a sale takes a bottle off and puts the listing back to one unit, or leaves it paused at zero.
Next.js 16 (App Router, Cache Components) on Vercel, TypeScript strict, Supabase (PostgreSQL 17,
Auth, RLS) with Drizzle, pnpm. DDD bounded contexts, hexagonal, vertical slices; business rules
live in the domain. Every owner sees only their own data, enforced by RLS.

```
access (sign-in, session, OwnerId) → inventory (perfumes, physical stock, movements) ← marketplace (Mercado Libre: OAuth, listings, sales)
```

Turn each milestone of the product brief into an OpenSpec change before writing code.

## Naming

- Contexts are `src/contexts/<ctx>/{domain,features,infrastructure}` plus `public-api.ts` and `testing/`; shared values in `src/shared/kernel/`, shared UI in `src/shared/ui/`. Today: `access`, `inventory`, `marketplace`.
- One folder per use case under `features/<verb-noun>/`: `use-case.ts` (or `query.ts`/`queries.ts` for reads), `action.ts` (`"use server"`), its client components, `*.test.ts`.
- A use case is a class with its ports in the constructor and one `execute()`.
- Adapters are named for their technology: `Drizzle*Repository`, `SupabaseAuth`, `MercadoLibre*`; fakes are `InMemory*`/`Fake*` in `<ctx>/testing/`.
- Routes and UI copy are Spanish (Argentina): `/ingresar`, `/inventario`, `/movimientos`, `/integraciones`, `/ajustes` (`/` redirects to `/inventario` until the panel exists); API routes under `/api/meli/`; `src/app/layout.tsx → lang="es"`. Code, comments, specs and commits are English.

## Core patterns

- The domain and the kernel are pure: no framework, ORM, SDK or I/O. `rg -l 'from "(next|react|drizzle-orm|pg|zod|@anthropic-ai/sdk|node:)' src/contexts/*/domain src/shared/kernel` → 0 hits. ESLint enforces it (`eslint.config.mjs → FRAMEWORKS_AND_IO`), and `tests/architecture.test.ts` proves the rules fire.
- A context reaches another only through its `public-api.ts`; inside a context, its own files are imported relatively. `rg -nP '@/contexts/\w+/(?!public-api)' src/contexts` → 0 hits.
- Slices never import adapters; adapters are built only in the composition root `src/server/container.ts`. `rg -n 'infrastructure/' src/contexts/*/features` → 0 hits.
- Request-scoped database work runs through `src/server/db.ts → asOwner(ownerId, work)`: one transaction as the `authenticated` role with the owner's JWT claims, so RLS applies. `getDb()` (privileged, bypasses RLS) is for migrations, tests and scripts; ESLint forbids `getDb`/`asOwner` under `src/contexts/` (`eslint.config.mjs → ONLY_PUBLIC_APIS`). `rg -n 'getDb|asOwner' src/contexts` → 0 hits. The one privileged read at request time is `src/server/account-directory.ts → DrizzleAccountDirectory` (Mercado Libre seller → owner, for the webhook and the poller, which have no session).
- Identity comes only from verified claims: `src/contexts/access/infrastructure/supabase-auth.ts → SupabaseAuth.currentOwner` (`getClaims()`), reached as `container.currentOwner()`. Every data page and every action calls it; `src/proxy.ts` only refreshes the cookie and redirects optimistically. Never take an owner id from a form.
- `@supabase/*` is imported only by `src/server/supabase.ts`, `src/proxy.ts` and `src/contexts/access/infrastructure/`. `rg -l '@supabase/' src` → only those. No Supabase client in the browser.
- A context's needs from another are a port in its own `domain/ports.ts`, implemented in its `infrastructure/` over the other's public API.
- Expected failures are `Result` values (`src/shared/kernel/result.ts`), never exceptions; the action maps each error `kind` to a Spanish message.
- Stock quantities are integers and never negative; a stock change and its movement are written in one transaction (`src/shared/kernel/unit-of-work.ts`, `src/server/unit-of-work.ts`).
- Time comes from the `Clock` port (`src/shared/kernel/clock.ts`); dates are `IsoDate` in `TIME_ZONE` (America/Argentina/Buenos_Aires). `rg -n 'new Date\(\)|Date\.now\(\)' src/contexts src/shared -g '!*.test.ts' -g '!**/testing/**'` → only `clock.ts`.
- Environment is read once in `src/server/config.ts` (zod-validated). `rg -n 'process\.env' src` → only that file and `src/instrumentation.ts` (Next needs the literal `process.env.NEXT_RUNTIME` there to keep Node code out of the Edge bundle).
- `src/shared/kernel/owner.ts → OwnerId` is the owner every context records; the domain never sees Supabase.
- Every infrastructure module but the Drizzle `schema.ts` files imports `server-only`. `rg --files-without-match 'import "server-only"' src/contexts/*/infrastructure -g '!*.test.ts' -g '!schema.ts'` → 0 hits.
- Pages read data inside `<Suspense>` in a component that starts with `await connection()`; no `'use cache'` on DB reads.
- Mutations are Server Actions in `features/*/action(s).ts` that end with `refresh()` or `redirect()`. `rg -l '"use server"' src` → only files under `src/contexts/*/features/`.
- Look and feel come from tokens: `src/app/tokens.css` holds every raw colour, size and type value (primitives named for the perfume world, then semantic `--color-*`, `--space-*`, `--text-*`, `--radius-*`, light only, no dark theme). `src/app/globals.css` and components use semantic tokens only. `rg -n '#[0-9a-fA-F]{3,8}\b|rgba?\(' src -g '*.css' -g '*.tsx' -g '!src/app/tokens.css'` → 0 hits. Design rationale: `openspec/changes/visual-redesign/design.md` (Nunito Sans throughout, the closest free match to Proxima Nova; a classic marketplace palette: yellow bar, blue actions, white page; the bottle tally as the one bold element).
- Screens are built from `src/shared/ui/` primitives (`Button`/`ButtonLink` with `pending` instead of `disabled`, `Badge`, `PageHeader`, `EmptyState`, `Field`, `FormMessages`, `StockTally`). Status is never colour alone (word + tone); form results go to always-present live regions (`FormMessages`).
- Numbers and dates are formatted only through `src/shared/ui/format.ts` (es-AR). `rg -n 'Intl\.(NumberFormat|DateTimeFormat)' src -g '!src/shared/ui/format.ts'` → 0 hits.

## Commands

| Command | What it does |
| --- | --- |
| `pnpm exec supabase start` / `stop` / `status` | Local Supabase (Docker): Postgres `54322`, API `54321`, Studio `54323`, Mailpit `54324` |
| `pnpm db:migrate` | Apply migrations in `db/migrations/` to `DATABASE_URL` (local, or production with its direct URL) |
| `pnpm dev` | The app on `:3000` (`PORT=3100 pnpm dev` for another port); with Mercado Libre on, it polls sales every 5 minutes |
| `pnpm dev:https` | The same over `https://localhost:3000` (Mercado Libre's OAuth needs HTTPS; mkcert asks for your password once) |
| `pnpm check` | `next typegen` + `tsc`, ESLint, unit and integration tests; run before presenting work |
| `pnpm test:unit` / `pnpm test:integration` | One half of the suite (integration needs `supabase start`; it creates `amir_test`) |
| `pnpm db:generate --name <x>` | Migration from the `infrastructure/schema.ts` files |
| `pnpm data:clear` | Wipe every table |

Single test: `pnpm exec vitest run src/shared/kernel/kernel.test.ts -t today`.

## On-demand context

| Module | Load it when |
| --- | --- |
| `architecture.md` | Adding a context, a slice, a port, an adapter or a cross-context call; touching `container.ts` |
| `data.md` | Drizzle schemas, migrations, RLS policies, `asOwner`, repositories, the unit of work |
| `auth.md` | Sign-in, the session, `src/proxy.ts`, Supabase Auth locally and in production |
| `marketplace.md` | Mercado Libre: OAuth and tokens, listings and links, sales, the listing-state table, polling, the webhook, the fake (`MELI_FAKE=1`) |
| `nextjs.md` | Pages, Server Actions, route handlers, client components, the dev server |
| `testing.md` | Writing or running tests, fakes, the test database |

All live in `.claude/context/`. The plan and the behaviour contract are OpenSpec: `openspec/changes/<name>/` while in flight, `openspec/specs/` once archived.

## Testing

- Vitest, two projects in `vitest.config.mts`: `unit` (`*.test.ts`) and `integration` (`*.integration.test.ts`, real PostgreSQL on `amir_test` in the local Supabase, files run one at a time).
- No mocking library: hand-written `InMemory*`/`Fake*` classes in `<ctx>/testing/`. `rg -n 'vi\.(mock|fn|spyOn)' src tests` → 0 hits.
- Spec scenarios are test names: `rg -c '\(spec: ' src` should only grow.
- There is no coverage gate and no CI; `pnpm check` is the gate.

## Hard rules

- Run `pnpm check` before presenting work and say plainly if it fails.
- Work in flight is an OpenSpec change: read `openspec/changes/<name>/tasks.md`, tick tasks in order, `openspec validate <name> --strict`. `/opsx:propose` is planning only.
- Before writing Next.js code, read the guide in `node_modules/next/dist/docs/` (see `AGENTS.md`); this Next 16 differs from older versions.
- Physical stock is the source of truth: Mercado Libre data never overwrites it.
- AMIR writes exactly one thing on Mercado Libre: a linked listing's `available_quantity` (1 to reactivate, 0 to pause), decided by `src/contexts/marketplace/domain/listing-state.ts → desiredListing`. It never creates, edits, closes or deletes listings, and leaves a listing the seller paused alone. `rg -n 'method: "(PUT|POST|DELETE)"' src/contexts/marketplace/infrastructure -g '!*.test.ts'` → only the PUT in `setQuantity` and the token POST.
- A Mercado Libre sale changes stock once: `marketplace.meli_orders` unique `(owner_id, order_id, item_id)` is claimed in the same transaction as the movement. Cancellations are flagged, never restocked.
- Mercado Libre tokens are encrypted (`TokenCipher`, `TOKEN_ENCRYPTION_KEY`) and never leave the adapters; refresh tokens are single-use, so refreshing happens under the account row lock (`stored-tokens.ts`).
- Schema changes go through Drizzle (`infrastructure/schema.ts` → `pnpm db:generate`) only, never Supabase Studio's table editor or `supabase/migrations/`. Every table has RLS enabled and owner policies.
- Sign-up stays off (`supabase/config.jsonc → enable_signup`, and the production project's settings): owners are created by the operator.
- No stock change without a movement: every write to a product's stock records its movement in the same transaction. Stock is never negative; archived products take no movements.
- Never commit `.env` or `var/`; commit only when asked.
