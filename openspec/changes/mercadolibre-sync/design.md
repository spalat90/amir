# Design

## Context

This change builds on `inventory-mvp`, which is implemented but not yet deployed or archived.
AMIR has an `access` context (Supabase Auth, `container.currentOwner()`) and an `inventory`
context (products, stock, movements). Every request-scoped query runs in
`src/server/db.ts → asOwner`, a transaction as `authenticated` with the owner's claims, so RLS
applies. `ChangeStock` locks the stock row, computes the movement in the domain, and writes stock
plus movement in one transaction. `inventory/public-api.ts` exports only `ProductId` today.

Mercado Libre facts this design relies on come from developers.mercadolibre.com.ar, read on
13/12/2026:

- **OAuth:** authorization at `https://auth.mercadolibre.com.ar/authorization` and tokens from
  `POST https://api.mercadolibre.com/oauth/token`. PKCE is optional per app and mandatory once
  enabled. The **redirect URI must be HTTPS and match exactly**. Access tokens last a few hours;
  trust `expires_in`. Refresh tokens are **single-use**, rotate on every refresh, last 6 months,
  and need the `offline_access` scope.
- **Listings:** `GET /users/{id}/items/search` returns item ids (`status` filter; `limit` ≤ 100;
  `search_type=scan` beyond 1000). Details come from `GET /items/bulk?ids=` with up to 20 ids;
  the older `/items?ids=` multiget is deprecated. The SKU is the `SELLER_SKU` attribute, with a
  fallback to `seller_custom_field`. Pictures are `pictures[].secure_url` on `*.mlstatic.com`.
- **Stock and status:** an item that sells its last unit goes `paused` / `out_of_stock`. A PUT
  with `available_quantity > 0` reactivates it. A PUT with `available_quantity: 0` pauses it, for
  `condition=new` items that are not of the free listing type. A `paused_by_seller` item does not
  reactivate on its own. A closed item can never be reactivated.
- **Orders:** the topic is `orders_v2`, and notifications must be answered **with 200 within
  500 ms**; failed ones are retried for an hour. `GET /orders/{id}` returns `status` (`paid`,
  `cancelled`, …) and `order_items[].item.id`, `variation_id` and `quantity`. `GET /orders/search`
  takes `seller`, `order.date_last_updated.from` (hour granularity) and `sort`.
- **App approval:** a new Devcenter app stays "pending review" for up to 3 business days, and
  logins fail until it is approved.

## Goals / Non-Goals

**Goals:**
- A sale changes the physical stock **exactly once**, in the same transaction that records the order as applied.
- The listing's state follows the stock (1 and active above 0, paused at 0), with no call when it is already right.
- The integration fails visibly and harmlessly: AMIR's stock never depends on Mercado Libre answering.
- Only the `marketplace` context knows about Mercado Libre; `inventory` stays unaware of it.

**Non-Goals:**
- A job queue or worker infrastructure. Polling plus an after-response handler is enough for one seller.
- Real-time sync faster than polling or webhooks provide.
- Mercado Libre variations, packs as one sale, or any site other than MLA.

## Decisions

### 1. A `marketplace` context; `inventory` exposes a small public API and a stock-changed port

- `src/contexts/marketplace/` follows the usual layout: `domain`, `features`, `infrastructure`,
  `testing`, `public-api`.
- `inventory/public-api.ts` gains plain functions that take an `InventoryRepos`:
  - `findProductsBySku`
  - `createProductFrom`
  - `recordExternalExit(repos, { productId, quantity, reason, userId, now })`, which wraps
    `applyStockChange` and returns the movement or a `StockError`
  - `stockOf`
  - the `InventoryRepos` type

  Marketplace binds them through its own port `InventoryGateway` (`marketplace/domain/ports.ts`),
  implemented in `marketplace/infrastructure/inventory-gateway.ts`.
- Inventory gets two ports that marketplace fills in through the container:
  - `ProductPictures { forProducts(ids) }`, so the inventory views can show photos;
  - `StockChanged { afterCommit(productId, newStock) }`. `ChangeStock`,
  `CreateProduct` (with stock) and the sale path call it after the unit of work commits. The
  container wires it to marketplace's `SyncListing` for linked products and to a no-op in tests.
  Inventory never imports marketplace.
- Alternative: marketplace polls stock and diffs it. Rejected because it is slower, and every
  manual change would wait for the next poll.

### 2. One transaction for "order applied + stock exit"

`ApplySale` runs in an `OwnerUnitOfWork` that binds marketplace repositories and the inventory
gateway to the same `tx`, the pattern mi-guitarra used for imports plus portfolio. Inside it:

1. Insert into `marketplace.meli_orders (owner_id, order_id, item_id)`, one row per order line, with `on conflict do nothing
   returning id`. No row returned means the order was already applied: stop.
2. Lock the product's stock and apply the OUT movement with the reason `Venta ML #<order>`.
   When stock is insufficient or the product is archived, record the order as `flagged` with the
   reason, and write no movement.
3. Commit. Then, outside the transaction, run `SyncListing` (decision 3).

The unique `(owner_id, order_id, item_id)` constraint makes notifications, polling and retries
idempotent without any locking outside the database. Cancelled orders update `meli_orders.status`
to `cancelled_after_sale` and add a `sync_events` warning. Stock never moves on a cancellation.

### 3. `SyncListing`: desired state from stock, minimal writes

The domain function `desiredListing(stock, listing) → { action: "none" | "activate" | "pause"; reason }`:

| Listing state now | Stock > 0 | Stock = 0 |
| --- | --- | --- |
| active, qty 1 | none | pause (`available_quantity: 0`) |
| active, qty > 1 | set qty 1 | pause |
| paused / out_of_stock | activate (`available_quantity: 1`) | none |
| paused_by_seller | none ("pausada por vos") | none |
| closed / under_review / other | none, flagged | none |

The current state is the last imported one, refreshed with `GET /items/{id}` right before a
write. A rejected PUT is recorded in `sync_events` with Mercado Libre's message and can be retried
from `/integraciones`. The stock change in AMIR is already committed and stands.

### 4. Sale detection: one `PollOrders` use case, three triggers

`PollOrders(account)` asks `GET /orders/search?seller=…&order.date_last_updated.from=<cursor − 1h>&sort=date_desc`
and pages through, applying `ApplySale` for paid orders and the cancellation rule for cancelled
ones. Then it advances `meli_accounts.orders_cursor`. The 1-hour overlap covers the API's
hour-only granularity, and idempotency absorbs the duplicates. It is triggered three ways:

- **Locally:** `src/instrumentation.ts → register()` (Node runtime, dev only) starts a 5-minute
  interval that calls the poller for every connected account.
- **Deployed:** `/api/meli/sync` (route handler, `Authorization: Bearer CRON_SECRET`). Vercel's
  Hobby cron runs only daily, so a Supabase `pg_cron` + `pg_net` job calls it every 5 minutes.
  The SQL to schedule it is documented and applied by hand in production. A Vercel cron covers it
  on Pro.
- **Webhook:** `/api/meli/notificaciones` answers 200 immediately and uses `after()` from
  `next/server` to fetch `/orders/{id}` and run `ApplySale` once the response is sent, meeting the
  500 ms rule.
- **On demand:** "Buscar ventas ahora" on `/integraciones` calls the same poller from a Server Action.

### 5. System runs act as the owner

The poller and the webhook have no user session. The composition root keeps one privileged
lookup, `DrizzleAccountDirectory`, over `getDb()`, which reads `meli_accounts` only:

- `seller_id → owner_id`, for the webhook;
- the list of connected accounts, for the poller.

Everything else then runs through `asOwner(ownerId)`, so RLS still scopes every product, stock
and movement read or write. The directory lives in `src/server/` (not in a context), next to
`asOwner`, and ESLint keeps `getDb` out of contexts as it does today.

### 6. OAuth with state and PKCE; tokens encrypted at rest

- `/ajustes` → the "Conectar" Server Action creates `state` (random, 32 bytes) and a PKCE
  `code_verifier`, stores both in an httpOnly, SameSite=Lax, 10-minute cookie bound to the owner
  id, and redirects to the authorization URL with `code_challenge` (S256).
- `/api/meli/callback` (route handler) checks the cookie, the state and the signed-in owner,
  exchanges the code, calls `GET /users/me` for the seller id and nickname, and stores the
  account. A seller id already connected to another owner is rejected.
- Tokens: AES-256-GCM with `TOKEN_ENCRYPTION_KEY` (32 bytes, base64, server-only), in
  `marketplace/infrastructure/token-cipher.ts` (`node:crypto`). Each stored value is
  `iv.ciphertext.tag`.
- Refresh: `MercadoLibreHttpApi` refreshes when `expires_at − 5 min < now`. Because refresh
  tokens are single-use, the refresh runs in a transaction that locks the account row
  (`select … for update`), re-reads it, refreshes only if the token is still stale, and stores
  the new pair before committing. Two concurrent syncs therefore never spend the same refresh
  token. On `invalid_grant` the account is marked `needs_reauth` and polling skips it.
- **Local HTTPS:** Mercado Libre requires an HTTPS redirect URI, so local development runs
  `next dev --experimental-https` (a `dev:https` script), and the app registers
  `https://localhost:3000/api/meli/callback` alongside the production URI.

### 7. Data model (schema `marketplace`, RLS like `inventory`)

| Table | Key columns | Notes |
| --- | --- | --- |
| `meli_accounts` | `owner_id` unique, `seller_id` unique, `nickname`, `access_token_enc`, `refresh_token_enc`, `expires_at`, `status` (`connected`/`needs_reauth`), `orders_cursor`, `last_sync_at` | Deleted on disconnect, after its tokens are cleared |
| `meli_listings` | `owner_id`, `account_id`, `item_id` (MLA…), `title`, `sku`, `status`, `sub_status`, `available_quantity`, `permalink`, `picture_url`, `has_variations`, `product_id` null (unique when set), `imported_at` | unique `(account_id, item_id)`; the link is `product_id` |
| `meli_orders` | `owner_id`, `order_id`, `item_id`, `quantity`, `status` (`applied`/`flagged`/`cancelled_after_sale`/`unlinked`), `flag_reason`, `product_id`, `paid_at` | unique `(owner_id, order_id, item_id)`: the idempotency key, one row per order line |
| `sync_events` | `owner_id`, `kind` (`import`, `poll`, `sale`, `listing_update`, `error`, `warning`), `item_id`, `order_id`, `message`, `created_at` | append-only, newest first on `/integraciones` |

- RLS works as in `inventory`: owner policies for select, insert and update, and no
  update/delete policy on `sync_events`.
- The directory in decision 5 reads `meli_accounts` as `postgres`, privileged, and only the
  columns it needs.
- Photos are `meli_listings.picture_url`, the first `pictures[].secure_url`. The inventory read
  models get the URL through a port that marketplace implements, so products never store
  Mercado Libre data. `next.config.ts → images.remotePatterns` allows `https://*.mlstatic.com`.

### 8. The HTTP adapter

`MercadoLibreHttpApi` takes `fetch`, the token provider and a clock, and maps responses to plain
domain values:

- listing ids, then `/items/bulk` in batches of 20;
- `SELLER_SKU` with a fallback to `seller_custom_field`, and the first picture.

A 429 or 5xx is retried with jittered exponential backoff, at most 3 times. Errors become
`Result` kinds (`unauthorized`, `rate-limited`, `rejected` with Mercado Libre's message,
`unavailable`). Tests use a fake `fetch` that answers from fixtures, recorded once from the docs'
shapes, as mi-guitarra's price adapters did.

## Risks / Trade-offs

- **The app can't log in until Mercado Libre approves it** (up to 3 business days). → The owner creates it first (task 1.1). Everything is built and tested against the fake API meanwhile.
- **`https://localhost` may be refused as a redirect URI.** → Try it first (task 1.1). Otherwise use a tunnel (`cloudflared`) with a fixed HTTPS name, or connect only from the deployed app.
- **Single-use refresh tokens can be lost** if the process dies after Mercado Libre rotates a token but before AMIR stores it. → Store inside the same locked transaction, and commit before using the new access token. The fallback is `needs_reauth`: the owner reconnects with one click.
- **A sale and a manual exit race on the last bottle.** → Both go through the stock row lock; the loser gets `insufficient` and is flagged ("vendido sin stock en AMIR") instead of going negative.
- **Pausing with `available_quantity: 0` works only for new, non-free listings.** → Perfumes are sold new. A refused pause is logged and shown as a failure.
- **The `pg_cron` schedule lives outside the repo's migrations**, because production URL and secret are not code. → It is documented in the README with the exact SQL, and verified in the production smoke test.
- **Webhooks need a public URL.** → Polling makes them optional. They are configured in the Devcenter once deployed.

## Migration Plan

1. The owner creates the Mercado Libre app in the Devcenter now:
   - scopes read, write and offline_access;
   - redirect URIs `https://localhost:3000/api/meli/callback` and, later, the Vercel one;
   - PKCE on.
2. Build everything against the fake API, with migrations for the `marketplace` schema, which
   are additive.
3. Once the app is approved, connect locally over HTTPS, import listings, and check the SKU
   matches. Then make one real sale test (a cheap listing, or a sale to a second account) and watch
   the movement and the reactivation.
4. After `inventory-mvp` is deployed: set the Vercel environment variables, add the production
   redirect URI, the notifications URL and the `orders_v2` topic in the Devcenter, and schedule
   `pg_cron`.
5. Rollback: disconnect the account in `/ajustes`, which stops every call. Migrations are additive.

## Open Questions

- The exact cadence of the deployed poller (5 minutes or less). It does not change the design.
