# Mercado Libre (the `marketplace` context)

Spec: `openspec/changes/mercadolibre-sync/specs/` (later `openspec/specs/`). Design rationale:
`openspec/changes/mercadolibre-sync/design.md`.

## The rule

The seller lists every perfume with **one unit**. `domain/listing-state.ts → desiredListing(stock, listing)`:

| Listing now | Stock > 0 | Stock = 0 |
| --- | --- | --- |
| active, 1 unit | nothing | pause (`available_quantity: 0`) |
| active, more units | set 1 | pause |
| paused, `out_of_stock` | activate (`available_quantity: 1`) | nothing |
| paused by the seller (no `out_of_stock`) | nothing | nothing |
| closed, under review, other | nothing (not updatable) | nothing |

`SyncListing` reads the listing fresh, applies the table, writes only when needed, and logs the
result. It runs after every sale (`ApplySale`) and after every committed stock change in
inventory, through the `StockChanged` port the container fills
(`src/server/container.ts → listingFollowsStock`). A failure is logged, and "Sincronizar" on
`/integraciones` retries it. The stock change stands either way.

## Linking (no SKUs)

The seller has no SKUs. `domain/name-match.ts → suggestByName` suggests, for each unlinked
listing, the unlinked product whose name (and brand) is in the title, with the size in ml and the
concentration from the title breaking ties (`readPresentation`). A tie or no fit means no
suggestion. Import never links: `/integraciones` shows "¿Es …? Vincular" (one click), a picker,
or "Crear el perfume desde esta publicación" (name = title, concentration and size from the title).

## Sales

- `domain/order.ts → decideOrder`: paid means apply, line by line; unpaid means wait; cancelled
  after applied means flag. Orders already handled are ignored.
- `ApplySale` claims `meli_orders (owner, order, item)` with `on conflict do nothing` and records
  the OUT `Venta ML #<order>` through `inventory/public-api → recordExternalExit`, in one
  transaction. No stock or archived products are flagged, not forced.
- Triggers:
  - `PollOrders` uses the cursor minus 1 h, because Mercado Libre filters dates by the hour.
  - Dev: `src/instrumentation.ts` → `src/server/dev-poller.ts` polls every 5 minutes.
  - Deployed: `/api/meli/sync` with Bearer `CRON_SECRET`, called by `pg_cron`; see the README.
  - Webhook: `/api/meli/notificaciones` answers 200 at once and does the work in `after()`;
    Mercado Libre wants an answer within 500 ms.
- The cursor of a new account starts at "now": earlier sales are already in the counted stock.

## OAuth and tokens

- "Conectar" is the **GET route** `/api/meli/connect`, not a Server Action. OAuth needs a
  full-page navigation; a Server Action's redirect is followed by the client router and leaves the
  URL on the callback. It sets the `amir_meli_oauth` cookie (state, PKCE verifier, owner;
  httpOnly, path `/api/meli`, 10 min).
- `/api/meli/callback` → `CompleteConnection` (checks state and owner, exchanges with the
  verifier, calls `users/me`) → `ImportListings`.
- Tokens: AES-256-GCM (`infrastructure/token-cipher.ts`). `StoredTokens.accessToken()` refreshes
  under `select … for update` on the account row. Refresh tokens are single-use, and on
  `invalid_grant` the account becomes `needs_reauth`.
- The redirect URI must be HTTPS and match exactly (Mercado Libre's rule). Locally use
  `pnpm dev:https`, which runs mkcert and needs your password once.

## Mercado Libre facts (developers.mercadolibre.com.ar, read 13/12/2026)

- Authorization is at `https://auth.mercadolibre.com.ar/authorization`; tokens come from
  `POST https://api.mercadolibre.com/oauth/token`. Trust `expires_in`, because the docs say 6 h
  and their examples say 3 h. Scopes are read, write and offline_access, which gives the refresh
  token. A new app is "pending review" for up to 3 business days.
- Item ids: `GET /users/{id}/items/search?search_type=scan` (scroll id). Details:
  `GET /items/bulk?ids=` with ≤ 20 ids; the older `/items?ids=` is deprecated.
- SKU: the `SELLER_SKU` attribute, falling back to `seller_custom_field` (read and stored, but unused: the seller has no SKUs). Pictures:
  `pictures[0].secure_url` (`*.mlstatic.com`).
- `PUT /items/{id} {available_quantity: n}` with n > 0 reactivates an `out_of_stock` item, and
  0 pauses it (new, non-free items). A `paused_by_seller` item needs `status: active`, which AMIR
  never sends. A closed item is final.
- Orders: topic `orders_v2`; `/orders/search?seller=&order.date_last_updated.from=&sort=date_desc`.

## Trying it without a real app

`MELI_FAKE=1` plus `TOKEN_ENCRYPTION_KEY` in `.env` (dev only): `src/server/fake-mercadolibre.ts`
holds three listings in memory (pictures in `public/fake-meli/`), the connection works without
leaving the app, and `/integraciones` shows "Simular venta" on linked listings. The state lives
in memory and resets when `pnpm dev` restarts.

## Tests

- Domain and slices run against `testing/fake-mercadolibre.ts`, `testing/in-memory.ts` and
  `testing/world.ts` (`marketplaceWorld()`).
- The HTTP adapter runs against a fake `fetch` with fixtures in `testing/fixtures/`, shaped like
  the docs.
- Against PostgreSQL, in `tests/`: `marketplace-repositories`, `stored-tokens` (two refreshes at
  once spend the token once) and `apply-sale` (one order applied three times at once → one
  movement).

## Status of the real account

- Devcenter app: not created yet (task 1.1 of `mercadolibre-sync`). Record the client id,
  approval date and the redirect URI decision here.
- First real sale test: pending (task 7.2).
