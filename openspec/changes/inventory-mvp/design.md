# Design

## Context

AMIR is a fresh skeleton (see `CLAUDE.md`). It has no contexts yet and an empty
`src/server/container.ts`. It uses Next.js 16 with Cache Components, Drizzle over
`node-postgres`, a Docker PostgreSQL on 5443 and Vitest with unit and integration projects.
ESLint and `drizzle.config.ts` derive the context list from `src/contexts/`. Next 16 calls
middleware **Proxy** (`src/proxy.ts`). Proxy suits optimistic redirects only, not authorization
(`node_modules/next/dist/docs/01-app/01-getting-started/16-proxy.md`).

The proposal moves hosting to Supabase and Vercel and adds a real multi-owner boundary (RLS).
The specs are in `specs/{owner-auth,product-catalog,stock-movements}/spec.md`.

## Goals / Non-Goals

**Goals:**
- RLS is the owner boundary. The app filters by owner too, but a missing filter must not leak data.
- One migration tool, Drizzle, for tables, constraints and RLS policies, locally and in production.
- Stock changes are atomic and serialize per product, proved by an integration test that runs two transactions at once.
- The browser never holds a database credential, a service-role key or a Supabase client.

**Non-Goals:**
- Supabase Realtime, Storage, Edge Functions or the browser-side Supabase client.
- PostgreSQL functions (RPC) for stock changes. The spec's suggestion is met by a transaction in the app; see decision 4.
- Roles beyond "owner": every signed-in user is the owner of their own data.

## Decisions

### 1. Contexts: `inventory` and `access`

- `inventory` holds the domain of both catalogue and stock: `Product` (SKU, name, brand,
  concentration, size, minimum, archived), `StockLevel` and `Movement`. Products and stock share
  invariants (archived products take no movements; creating a product with stock writes an
  INITIAL movement), so splitting them into two contexts would only add a gateway.
- `access` owns sign-in and sign-out (`features/sign-in`, `features/sign-out`) and the
  `CurrentOwner` query. `SupabaseAuth` sits in its `infrastructure/`. Its `public-api.ts`
  exports `OwnerId` and the session check that the other contexts' actions call. Putting auth in
  a context keeps `"use server"` under `src/contexts/*/features/`, as `CLAUDE.md` requires.
- Alternative: auth helpers in `src/server/`. Rejected because Server Actions must live in
  slices, and a context keeps sign-in testable with a fake.

### 2. Auth: `@supabase/ssr` on the server only

- `src/server/supabase.ts` builds `createServerClient(url, publishableKey, { cookies })` over
  `next/headers` `cookies()`. It is the only file that imports `@supabase/*` besides `src/proxy.ts`.
- `src/proxy.ts` refreshes the session cookie on each request (the `@supabase/ssr` pattern) and
  redirects to `/ingresar?volver=<path>` when there is no session. It does an optimistic check
  only. The matcher excludes static assets.
- The authoritative check happens wherever data is touched. Each page's data component and each
  Server Action calls `container.currentOwner()`. That call verifies the JWT
  (`supabase.auth.getClaims()`, which validates the signature, not `getSession()`) and returns
  `Result<OwnerId, { kind: "signed-out" }>`.
- Login: a Server Action calls `signInWithPassword`. On failure it returns one generic error and
  the email typed. Sign-up is off in `supabase/config.toml` (`[auth] enable_signup = false`) and
  in the production project settings. The owner account is created in the Supabase dashboard.
- Alternative: a browser Supabase client with a client-side login form. Rejected because it
  would ship the client to the browser and spread auth across two runtimes for no gain.

### 3. Database access as the signed-in user, so RLS applies

Drizzle connects through `DATABASE_URL` as a privileged role, which bypasses RLS. Every
request-scoped database call therefore runs inside a transaction that first does:

```sql
select set_config('request.jwt.claims', '{"sub":"<owner uuid>","role":"authenticated"}', true);
set local role authenticated;
```

`auth.uid()` and the policies then see the owner, and the role drop makes RLS apply.
`src/server/db.ts` gains `asOwner(ownerId, work: (tx: Db) => Promise<T>)`. The composition
root binds repositories to that `tx` through a `DrizzleUnitOfWork`, the same pattern
mi-guitarra used. Use cases and queries receive a `UnitOfWork<InventoryRepos>` port and never
see the owner plumbing. The owner id comes only from the verified claims (decision 2), never from
a form.

- Policies (Drizzle `pgPolicy`, `to: authenticatedRole` from `drizzle-orm/supabase`): on
  `products`, `inventory` and `stock_movements`, `using`/`with check (owner_id = auth.uid())`
  for select, insert and update. `stock_movements` has no update or delete policy, so movements
  are append-only at the database. `enableRLS()` is set on every table.
- `owner_id uuid not null default auth.uid() references auth.users(id)` is on all three tables,
  so a row inserted without an owner still gets the right one. `authUsers` comes from
  `drizzle-orm/supabase`.
- Alternative: Supabase's PostgREST client (`supabase.from(...)`), which applies RLS natively.
  Rejected because it would drop Drizzle, its types, the unit of work, and transactions spanning
  several statements, which decision 4 needs.

### 4. Stock changes: one transaction, a row lock, a check constraint

`ChangeStock.execute({ productId, kind: "in" | "out" | "set", quantity, reason })` runs in one
`asOwner` transaction:

1. `select … from inventory.inventory where product_id = $1 for update` locks the row; the product's archived flag is read in the same query.
2. The domain computes the result: `StockLevel.apply(change) → Result<Movement, StockError>`
   (`not-found`, `archived`, `insufficient`, `invalid-quantity`, `unchanged`).
3. The transaction updates `physical_stock` and inserts the movement, or rolls back on an error.

The lock serializes concurrent changes to one product (spec "Two exits at once"). Changes to
different products do not block each other. `check (physical_stock >= 0)` and
`check (new_stock = previous_stock + quantity_delta)` back the domain rules in the database.
- Alternative: a PL/pgSQL function per change, as the spec suggests. Rejected for now: it moves
  business rules out of the tested domain and into SQL. The row lock gives the same atomicity.
  It stays an option if a second client (the Mercado Libre webhook) needs to change stock
  without going through the app.
- Alternative: optimistic version checks. Rejected because they would turn the "two exits at
  once" scenario into a retry loop for the user.

### 5. Data model (schema `inventory`)

| Table | Columns (beyond `id uuid pk`, `owner_id`) | Constraints |
| --- | --- | --- |
| `products` | `sku text`, `name text`, `brand text null`, `concentration text null` (EDP, EDT, parfum, cologne, other), `size_ml int null`, `description text null`, `min_stock int null`, `archived_at timestamptz null`, `created_at`, `updated_at` | unique `(owner_id, lower(sku))`; `size_ml > 0`; `min_stock >= 0`; concentration in the list |
| `inventory` | `product_id uuid unique references products`, `physical_stock int`, `updated_at` | `physical_stock >= 0` |
| `stock_movements` | `product_id uuid references products`, `user_id uuid` (who), `movement_type` enum (INITIAL, IN, OUT, ADJUSTMENT), `quantity_delta int`, `previous_stock int`, `new_stock int`, `reason text null`, `created_at timestamptz` | `quantity_delta <> 0`; `new_stock = previous_stock + quantity_delta`; `new_stock >= 0`; index `(owner_id, created_at desc)`, `(product_id, created_at desc)` |

- `archived_at` replaces the spec's `is_active`: it is the same flag, and it records when the product was archived.
- The SKU is stored trimmed, as typed. Uniqueness ignores case through the `lower(sku)`
  expression index. A unique violation (`23505`) maps to `Result` `{ kind: "sku-taken" }` in the
  repository.
- Search: `sku ilike $q or name ilike $q or brand ilike $q`, where `$q` wraps the term in `%…%`
  with `%`, `_` and `\` escaped. A trigram index waits until the catalogue is large enough to need one.
- Quantities are `integer`. They map to JS `number`: stock counts are integers well inside the
  safe range, so `decimal.js` is not used. The domain validates `Number.isSafeInteger`.

### 6. Local development and tests

- The Supabase CLI (`supabase init` / `supabase start`, a devDependency `supabase`) replaces
  `docker-compose.yml`. It runs Postgres on `54322`, the API on `54321` and Studio. Ports go in
  `supabase/config.toml`.
- Drizzle owns migrations (`db/migrations/`). `pnpm db:migrate` applies them to whatever
  `DATABASE_URL` names, local or production. Supabase CLI migrations are not used, so there is
  one migration history.
- Integration tests use an `amir_test` database in the local Supabase Postgres. The roles
  (`authenticated`, `anon`) exist cluster-wide there. `tests/global-setup.ts` creates the
  database if missing and adds a minimal `auth` stub (`auth.users(id uuid pk)` and `auth.uid()`
  reading `request.jwt.claims`, as Supabase defines it) before running the Drizzle migrations.
  RLS, constraints and concurrency are then exercised for real, and tests never wipe dev data.
- `tests/db.ts → resetDatabase` truncates only the schemas named after `src/contexts/*`, never
  `auth`, `storage` and the other Supabase schemas.
- A helper `asTestOwner(id)` inserts an `auth.users` row and runs work through the same `asOwner` as the app.

### 7. Configuration and deployment

- `src/server/config.ts` reads `DATABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL` and
  `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (the anon key). `ANTHROPIC_API_KEY` and `CLAUDE_BIN`
  are dropped, together with `src/server/claude-cli.ts` and `@anthropic-ai/sdk`: nothing in the
  MVP uses Claude. They can come back with a feature that needs them.
- Production: on Vercel, `DATABASE_URL` is Supabase's **transaction pooler** (Supavisor, port
  6543). The `pg` Pool is small (`max: 3`) per function instance. `node-postgres` sends unnamed
  statements, so the transaction pooler works without prepared-statement settings. `SET LOCAL`
  and `set_config(..., true)` are transaction-scoped, so they are safe on a transaction pooler.
  Migrations run from the owner's machine against the **direct/session** connection string
  (port 5432).
- Vercel: the framework preset is Next.js, with no `vercel.json` unless needed. Environment
  variables are set for Production and Preview, and the region is close to the Supabase project
  (São Paulo, `gru1`, if the Supabase project is in `sa-east-1`).
- No service-role key is needed: nothing bypasses RLS at runtime.

## Risks / Trade-offs

- [Drizzle connects as a role that bypasses RLS, and a code path that skips `asOwner` would see every owner's data] → The container hands out repositories only through `asOwner`; there is no request-scoped `getDb()` repository. An integration test queries as owner A without an owner filter and expects only A's rows. ESLint forbids importing `getDb` from `src/contexts/`.
- [`set local role authenticated` needs the connecting role to be a member of `authenticated`] → True for Supabase's `postgres` role locally and in the hosted pooler. The first integration test fails loudly if it is not.
- [The row lock makes many concurrent changes to one product wait] → Acceptable for one seller. Lock hold time is one short transaction.
- [Supabase local Postgres needs Docker and the CLI, a heavier setup than one container] → Documented in README. `supabase start` is one command.
- [Two migration systems could drift if someone uses Supabase Studio's table editor] → `CLAUDE.md` says that schema changes go through Drizzle only, and Studio is for reading.
- [Vercel serverless functions plus a connection pool can exhaust connections] → Transaction pooler plus `max: 3`. Revisit with `@vercel/functions` `attachDatabasePool` if Fluid compute keeps instances warm.
- [Removing Claude dependencies the skeleton carried] → Nothing uses them, and they can be re-added from mi-guitarra if needed.

## Migration Plan

1. Local: `supabase start`, copy the keys it prints into `.env`, `pnpm db:migrate`, create the
   owner user in local Studio (Auth → Users), `pnpm dev`.
2. Production (owner's accounts): create the Supabase project (region `sa-east-1`), turn off
   sign-ups, create the owner user, and run `pnpm db:migrate` with the direct connection string.
   Create the Vercel project from the repo and set the three variables, using the pooler URL for
   `DATABASE_URL`. Deploy.
3. Verify in production: an unauthenticated visit redirects to `/ingresar`, sign-in works, a
   product can be created and adjusted, and a second test user sees nothing of the first.
4. Rollback: Vercel "Promote" of the previous deployment. Migrations are additive in this change,
   so the first deploy has nothing to roll back in the database.

## Open Questions

- The Supabase project's region and the Vercel team or account to deploy under: the owner picks them when creating the projects. Neither changes the design.
- The production domain: the Vercel default is fine for the MVP, and a custom domain only adds a DNS step.
