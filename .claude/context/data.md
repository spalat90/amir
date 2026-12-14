# Data layer

Supabase PostgreSQL 17 (locally `pnpm exec supabase start`, port 54322) through Drizzle ORM with
`node-postgres`. Drizzle is the only migration tool; `supabase/migrations/` stays empty.

## Running as the owner (RLS)

- `DATABASE_URL` connects as `postgres`, which bypasses RLS. Request-scoped work therefore runs in
  `src/server/db.ts → asOwner(ownerId, work)`: one transaction that sets
  `request.jwt.claims` (so `auth.uid()` is the owner) and `set local role authenticated` (so RLS
  applies). Both end with the transaction, which keeps them safe on Supabase's transaction pooler.
- The container binds repositories to the `tx` that `asOwner` hands over; contexts never import
  `getDb` or `asOwner` (ESLint).
- Every table: `owner_id uuid not null default auth.uid() references auth.users`, `enableRLS()`,
  and `pgPolicy(..., { to: authenticatedRole, using/withCheck: owner_id = auth.uid() })`
  (`drizzle-orm/supabase`). Tables in a custom schema also need `grant usage on schema` and table
  grants to `authenticated` in a custom migration (`pnpm db:generate --custom --name <x>`).

## Schemas and migrations

- One PostgreSQL schema per context that stores data, declared in its `infrastructure/schema.ts`
  with `pgSchema("<ctx>")` (`drizzle.config.ts → schemaFilter` lists the context folders).
- No foreign key crosses contexts, except to `auth.users`.
- Change a schema, then `pnpm db:generate --name <what>` and `pnpm db:migrate`. Never edit an applied migration.
- Production: `DATABASE_URL=<direct connection, port 5432> pnpm db:migrate` from your machine;
  the app on Vercel uses the transaction pooler (port 6543).
- Integration tests migrate `amir_test` themselves (`tests/global-setup.ts`), after a minimal
  `auth` stub shaped like Supabase's.

## Repositories

- Repository interfaces are domain ports (`domain/ports.ts`); Drizzle implementations live in
  `infrastructure/` and take `Db` (the database or a transaction).
- An aggregate is saved whole. Movements are append-only: no update or delete policy exists.

## Stock integrity

- A stock change locks its inventory row (`select … for update`) inside the `asOwner`
  transaction, writes the new stock and the movement, and refuses a negative result.
- `check (physical_stock >= 0)`, the movement arithmetic check and the unique `(owner_id, lower(sku))` (SKU optional, never shown: the seller uses none; NULLs never collide)
  index back the domain rules in the database.
