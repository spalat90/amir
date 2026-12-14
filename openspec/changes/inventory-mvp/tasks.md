# Tasks

## 1. Supabase locally, Drizzle on top

- [x] 1.1 Add `supabase` (dev), `@supabase/supabase-js` and `@supabase/ssr`; remove `@anthropic-ai/sdk`, `src/server/claude-cli.ts`, `docker-compose.yml` and `docker/`. Verify `pnpm install` succeeds and `rg -n 'anthropic|claude-cli|5443' src tests eslint.config.mjs` → 0 hits
- [x] 1.2 `pnpm exec supabase init`; in `supabase/config.toml` set `[auth] enable_signup = false` and the site URL `http://localhost:3000`. Verify `pnpm exec supabase start` prints the API URL, the publishable key and Postgres on `54322`
- [x] 1.3 `src/server/config.ts`: `DATABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are required, and Claude settings are removed; `.env.example` points at the local Supabase. Verify `src/server/config.test.ts` covers missing, blank and valid values and passes
- [x] 1.4 `src/server/db.ts`: `asOwner(ownerId, work)` runs `work` in a transaction after `set_config('request.jwt.claims', …, true)` and `set local role authenticated`; the Pool uses `max: 3`. Add an ESLint rule that forbids `@/server/db` under `src/contexts/` and a case in `tests/architecture.test.ts` proving it fires
- [x] 1.5 Test database: `tests/global-setup.ts` creates `amir_test` in the local Supabase Postgres if missing, installs the `auth` stub (`auth.users`, `auth.uid()` from `request.jwt.claims`) and runs Drizzle migrations. `tests/db.ts → resetDatabase` truncates only the schemas named after `src/contexts/*`. Add `tests/owners.ts → asTestOwner`. Verify with an integration test that `asOwner` sees `auth.uid()` = the owner and `current_user` = `authenticated`

## 2. `access` context: sign-in, sign-out, the session

- [x] 2.1 `src/server/supabase.ts`: the server client over `cookies()`. `src/contexts/access/`: domain `OwnerId` and the `Auth` port (`signIn`, `signOut`, `currentOwner` via `getClaims()`), `infrastructure/supabase-auth.ts` (imports `server-only`), and `testing/fake-auth.ts`. Verify `pnpm lint` passes with the new context picked up automatically
- [x] 2.2 Slice `features/sign-in` (use case, action, form) and page `src/app/ingresar/page.tsx`: wrong credentials give one generic Spanish message and keep the email; success redirects to `volver` or `/inventario`, accepting only same-site paths. Verify unit tests `(spec: Valid credentials)`, `(spec: Wrong credentials)` and `(spec: Return after signing in)` with `FakeAuth`
- [x] 2.3 Slice `features/sign-out` (action plus a button in the layout header showing the owner's email inside `<Suspense>`). Verify the unit test `(spec: Signing out)`
- [x] 2.4 `src/proxy.ts`: refresh the Supabase session cookie and redirect to `/ingresar?volver=…` without a session, with a matcher that skips `_next` and static files. `container.currentOwner()` returns `Result<OwnerId, signed-out>` for pages and actions. Verify by hand with `pnpm dev`: `/inventario` without a session lands on `/ingresar`, and the sign-in page has no sign-up link `(spec: No sign-up)`
- [x] 2.5 Update `CLAUDE.md` (the contexts, `asOwner`, auth rules, Supabase commands) and `.claude/context/{architecture,data,nextjs,testing}.md` with what 1.x and 2.x introduced. Verify every `rg` probe in `CLAUDE.md` returns what it claims

## 3. `inventory` domain

- [x] 3.1 `domain/product.ts → Product`: create, edit, archive and restore, with SKU trimmed, name required, concentration in the list, `sizeMl > 0`, `minStock >= 0`, and validation errors as `Result` kinds naming the field. Verify the unit tests `(spec: Invalid size or minimum)`, `(spec: Missing SKU or name)`, `(spec: Archiving)` and `(spec: Restoring)`
- [x] 3.2 `domain/stock.ts → StockLevel.apply(change)`: in, out and set produce IN, OUT and ADJUSTMENT movements with delta, before and after; it refuses negative results, archived products, zero, negative or fractional quantities, and unchanged sets. Verify the unit tests `(spec: Stock entry)`, `(spec: Stock exit)`, `(spec: Stock adjustment)`, `(spec: Adjustment upward)`, `(spec: Adjustment to the same quantity)`, `(spec: Entry or exit of zero or less)`, `(spec: Removing more than there is)`, `(spec: Setting a negative quantity)` and `(spec: Entry on an archived product)`
- [x] 3.3 `domain/stock-status.ts`: "Sin stock", "Stock bajo" and "En stock" from stock and minimum. Verify the unit test `(spec: Status from stock and minimum)`
- [x] 3.4 `domain/ports.ts` (`ProductRepository`, `StockRepository` with `lockForUpdate`, `MovementRepository`, `InventoryRepos`) and `testing/in-memory.ts` (copies on read, rollback on throw). Verify a unit test showing the in-memory unit rolls back a failed change

## 4. `inventory` persistence with RLS

- [x] 4.1 `infrastructure/schema.ts` in schema `inventory`: tables, enum, checks, unique `(owner_id, lower(sku))`, indexes, `owner_id default auth.uid() references auth.users`, `enableRLS()`, and `pgPolicy` for select, insert and update to `authenticated` (no update or delete on movements). `pnpm db:generate --name inventory`, then apply. Verify `pnpm db:migrate` succeeds on local Supabase and on `amir_test`
- [x] 4.2 `infrastructure/drizzle-repositories.ts`: products (save, find, list with search and escaped `ilike`, archived view; `23505` → `sku-taken`), stock (`select … for update`), and movements (append, by product, recent). Verify integration tests `(spec: Duplicate SKU)`, `(spec: Same SKU with different case)`, `(spec: Same SKU for another owner)` and `(spec: Search by part of the name or SKU)`
- [x] 4.3 RLS integration tests through `asOwner` with two test owners. Verify `(spec: Another owner's products are invisible)`, `(spec: Another owner's product cannot be changed)` and `(spec: Isolation holds at the database)`, the last being an unfiltered `select` returning only the caller's rows, plus a movement `update` that the database refuses

## 5. `inventory` slices and screens

- [x] 5.1 `features/create-product` (use case in one unit of work: product, inventory, INITIAL movement if stock > 0; action; form) and page `/inventario/nuevo`. Verify the unit tests `(spec: Two sizes are two products)`, `(spec: Product with a unique SKU)`, `(spec: Initial stock above zero)` and `(spec: Initial stock of zero)`
- [x] 5.2 `features/edit-product` and `features/archive-product` (archive and restore). Verify the unit tests `(spec: Editing the minimum stock)` and `(spec: Editing to a taken SKU)`
- [x] 5.3 `features/change-stock` (use case on the locked row; action with add, remove and set, plus reason; Spanish messages per error kind including "solo hay N"). Verify an integration test `(spec: No change without a movement)` and `(spec: Failure while saving)` (a forced insert failure leaves the stock unchanged)
- [x] 5.4 Concurrency integration test: two `asOwner` transactions remove 3 from 10 at once, and two remove 3 from 5 at once. Verify `(spec: Two exits at once)` and `(spec: Two exits that do not both fit)`
- [x] 5.5 `features/list-products` (query plus the table with status badges, search box and archived toggle) and page `/inventario`; `features/product-history` and page `/inventario/[id]` (details, stock form, history in Buenos Aires time); `features/recent-movements` and page `/movimientos`. Add both to `NAV`. Verify the unit tests `(spec: A product's history)`, `(spec: Recent movements across products)` and `(spec: Archived products view)` on the queries; check by hand in the browser that each page renders inside `<Suspense>` with `await connection()`
- [x] 5.6 Wire every slice in `src/server/container.ts` behind `asOwner`. Verify `pnpm check` passes and, in `pnpm dev`, a full flow works: sign in, create a perfume with 10 units, remove 4, set to 3, see three movements, archive it

## 6. Deploy to Vercel with Supabase

- [x] 6.1 Document in `README.md` the production setup: Supabase project (region, sign-ups off, owner user, direct vs pooler URLs), `DATABASE_URL=<direct> pnpm db:migrate`, and the Vercel project with its three variables and region. Verify a `pnpm build` with production-like env vars succeeds locally
- [x] 6.2 With the owner: create the Supabase project and owner user, run the migrations against it, create and link the Vercel project (`vercel link`, the owner runs `! vercel login`), set the env vars, and deploy. Verify the deployment URL answers
  - Done 2026-12-14: Supabase project `amir database` (us-east-1), 6 migrations applied with RLS on every table; Vercel project `amir` linked to GitHub, functions in `iad1`, https://amir-peach-three.vercel.app answers (`/inventario` → 307 to `/ingresar`, `/ingresar` 200)
- [ ] 6.3 Production smoke test: a visit without a session redirects to `/ingresar`; the owner signs in, creates a product, changes its stock and sees the movement; a second test user sees none of it and is then deleted. Record the result in the README's "Checked in production" note
