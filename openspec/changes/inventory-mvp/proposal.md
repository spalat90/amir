# Proposal

## Why

A perfume seller on Mercado Libre needs to know how many bottles they physically own,
independently of what the marketplace shows. Mercado Libre's stock is not a reliable inventory
record: there is no audit trail, no low-stock view, and nothing separates physical stock from
listed stock. AMIR starts by being that record. Later it will compare it against Mercado Libre.

This change delivers the spec's Milestones 1 and 2 plus the deployment setup from Milestone 4:
an authenticated owner can keep a catalogue of perfumes and their physical stock, and every
change to that stock is recorded. The app runs on Vercel against Supabase.

## What Changes

- **Platform**: Supabase replaces the local Docker PostgreSQL. It provides the Postgres
  database, Supabase Auth for login and Row Level Security for owner isolation. The Supabase CLI
  provides the local stack. Drizzle stays the ORM and migration tool. The app deploys to Vercel.
- **Auth**: Login with email and password. Every route except `/ingresar` is protected. Public
  sign-up is off: the owner account is created from Supabase.
- **Product catalogue**: Create, edit and archive perfumes. A product is one presentation of a
  perfume: brand, name, concentration (EDP, EDT, parfum, cologne…) and size in ml. Each has its
  own SKU, unique per owner, an optional description and an optional minimum stock. Products are
  archived, never deleted.
- **Physical stock and movements**: Every product has one inventory record with an integer stock
  that is never negative. Stock changes only through a movement: INITIAL, IN, OUT or ADJUSTMENT.
  Each movement stores its delta, the stock before and after, an optional reason, the user and the
  time. A stock change and its movement are one transaction, and concurrent changes serialize.
  Archived products take no movements.
- **Screens (minimum to use it)**: `/ingresar` (login); `/inventario` lists products with their
  stock and status and has search by SKU or name; a product page shows its movement history and
  has a stock form (add, remove, set); `/movimientos` shows recent movements.
- **Out of scope** (later changes): dashboard metrics, filters, sorting and pagination,
  in-table quick adjust, Tailwind/shadcn, the Mercado Libre integration, CSV import, variations
  as a separate concept, and decants sold by the ml.

## Capabilities

### New Capabilities
- `owner-auth`: Supabase Auth login and logout, protected routes, and per-owner data isolation enforced by RLS.
- `product-catalog`: Perfume products (brand, name, concentration, ml, SKU unique per owner, minimum stock), creation, editing, archiving, listing and search.
- `stock-movements`: Physical stock per product, the four movement types, the never-negative and archived-product rules, atomic and concurrency-safe changes, and the movement history.

### Modified Capabilities
<!-- none: no specs exist yet -->

## Impact

- **New dependencies**: `@supabase/supabase-js` and `@supabase/ssr`. Supabase CLI (dev) for the local stack and its migrations of auth-related SQL.
- **Removed**: `docker-compose.yml` and `docker/`. Local Postgres now comes from `supabase start`.
- **Config**: `src/server/config.ts` gains `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (publishable) and `DATABASE_URL` (pooled, server-only). `.env.example` and the docs change to match.
- **Code**: a new `inventory` context (`src/contexts/inventory/`); `src/proxy.ts` for the session refresh and optimistic redirect; a Supabase-aware DB access path in `src/server/` that runs queries as the signed-in user so RLS applies.
- **Docs**: `CLAUDE.md`, `.claude/context/{data,nextjs,testing}.md`, `README.md` (Supabase, Vercel, ports, commands).
- **Hosting**: a Vercel project and a Supabase project (production). Creating these and setting their secrets is done by the owner; the change documents the steps and verifies them.
