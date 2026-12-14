# Tasks

## 1. Mercado Libre app and configuration

- [ ] 1.1 With the owner: create the Mercado Libre app in the Devcenter (scopes read, write, offline_access; PKCE on; redirect URI `https://localhost:3000/api/meli/callback`) and note whether `https://localhost` is accepted. Record the client id, the approval state and the redirect decision (localhost, a tunnel, or deployed only) in `.claude/context/marketplace.md`
- [x] 1.2 `src/server/config.ts`: `MELI_CLIENT_ID`, `MELI_CLIENT_SECRET`, `MELI_REDIRECT_URI`, `TOKEN_ENCRYPTION_KEY` (32 bytes, base64) and `CRON_SECRET`, all server-only and optional together (the integration is off when absent); `.env.example` documents them. Verify `src/server/config.test.ts` covers all present, all absent, and a malformed encryption key
- [ ] 1.3 Add a `dev:https` script (`next dev --experimental-https`); in `next.config.ts`, add `images.remotePatterns` for `https://*.mlstatic.com`. Verify `pnpm dev:https` serves `https://localhost:3000/ingresar` and `pnpm check` passes

## 2. `marketplace` domain

- [x] 2.1 `domain/listing.ts`: `Listing` (item id, title, SKU from `SELLER_SKU` with a `seller_custom_field` fallback, status and sub-status, quantity, permalink, picture, has-variations) and `matchBySku(listings, products)`, which links on exactly one unlinked product with the same SKU key and never links a listing with variations. Verify the unit tests `(spec: Matching SKU)`, `(spec: No match)`, `(spec: Product already linked)` and `(spec: Listing with variations)`
- [x] 2.2 `domain/listing-state.ts → desiredListing(stock, listing)`, following the table in design decision 3. Verify the unit tests `(spec: Sold, bottles remain (reactivation))`, `(spec: Sold, last bottle)`, `(spec: Restocked in AMIR)`, `(spec: Sold in person)`, `(spec: Paused by the seller)` and `(spec: Listing already right)`
- [x] 2.3 `domain/order.ts`: classify an order (paid for a linked listing → apply; not paid → wait; unlinked → record; cancelled after applied → flag) and read the quantity per item. Verify the unit tests `(spec: Order not yet paid)`, `(spec: Order for an unlinked listing)` and `(spec: Cancelled after the sale)`
- [x] 2.4 `domain/ports.ts` (`MercadoLibreApi`, `AccountRepository`, `ListingRepository`, `OrderRepository`, `SyncLog`, `InventoryGateway`) and `testing/` fakes (`FakeMercadoLibre` with listings and orders and a record of PUTs, plus in-memory repositories with rollback). Verify a unit test showing that the fake records no PUT when `desiredListing` says `none`

## 3. Inventory hooks (public API and ports)

- [x] 3.1 `inventory/public-api.ts`: `findProductsBySku`, `createProductFrom`, `recordExternalExit` and `stockOf` over `InventoryRepos`, plus the types. Verify unit tests for `recordExternalExit` (an OUT with the reason; `insufficient` and `archived` returned, not thrown) and that `rg -nP '@/contexts/\w+/(?!public-api)' src/contexts` still finds nothing
- [x] 3.2 Inventory ports `StockChanged` (called by `ChangeStock` and `CreateProduct` after the unit of work commits) and `ProductPictures` (used by `ListProducts`, `GetProductHistory` and `RecentMovements`). The container wires a no-op and an empty map until section 6. Verify the existing tests still pass, and add a unit test where `ChangeStock` calls `StockChanged` once with the new stock, and not at all on a refused change
- [x] 3.3 Show photos: a thumbnail in the inventory table, a larger picture on the product page, a small one in the movement lists, and a placeholder without a picture. Use `next/image` with the remote pattern. Verify in the browser with a fake picture URL, then `(spec: Photo in the inventory)` with real data in task 7.2

## 4. Persistence and the Mercado Libre adapter

- [x] 4.1 `marketplace/infrastructure/schema.ts` (tables per design decision 7, RLS policies, the unique keys), a grants migration, and `pnpm db:generate` and `pnpm db:migrate`. Verify migrations apply to the local database and to `amir_test`
- [x] 4.2 Drizzle repositories, plus `src/server/account-directory.ts → DrizzleAccountDirectory` (privileged; `meli_accounts` only: seller → owner, connected accounts). Verify the integration tests `(spec: One account per owner)`, the uniqueness of `(account_id, order_id)`, and RLS isolation of listings and orders between two owners
- [x] 4.3 `infrastructure/token-cipher.ts` (AES-256-GCM) and `infrastructure/mercadolibre-http-api.ts`: authorize URL, code exchange, refresh under the account row lock, `users/me`, item ids with paging, `/items/bulk` in batches of 20, `GET` and `PUT /items/{id}`, orders search and `GET /orders/{id}`, with backoff on 429 and 5xx and errors as `Result` kinds. Verify unit tests with a fake `fetch` over fixture JSON (SKU from the attribute and from the fallback; first `secure_url`; a refresh stores the new pair; `invalid_grant` → `needs_reauth`; a 429 retried, then `rate-limited`), and that the cipher round-trips and rejects a tampered value
- [x] 4.4 Concurrency integration test: two refreshes at once spend the refresh token once and both get a valid access token. Verify `(spec: Expired access token)`

## 5. Connection: `/ajustes`

- [x] 5.1 Slice `features/connect-account`: a Server Action creates the state, the PKCE verifier and the cookie, then redirects. The route `src/app/api/meli/callback/route.ts` checks the cookie, the state and the owner, exchanges the code, stores the account and starts the first import. Verify the unit tests `(spec: Successful connection)`, `(spec: Authorization refused)` and `(spec: Forged or stale callback)` with `FakeMercadoLibre`
- [x] 5.2 Slice `features/disconnect-account` and page `/ajustes` (connection state, nickname, "Conectar" or "Desconectar", and the "Reconectá" banner on `needs_reauth`), added to `NAV`. Verify the unit tests `(spec: Disconnecting)`, `(spec: Revoked access)` and `(spec: Reconnecting)`, and a render check that no page includes a token `(spec: Tokens never reach the browser)`, by grepping the HTML of `/ajustes` and `/integraciones` for the stored token values in an integration test

## 6. Listings, sales and `/integraciones`

- [x] 6.1 Slice `features/import-listings` (upsert by item id, then `matchBySku`, a `sync_events` entry), plus `features/link-listing` (link, unlink, create a product from a listing through `inventory/public-api`). Verify `(spec: First import)`, `(spec: Re-import)`, `(spec: Manual link)`, `(spec: Create product from listing)`, `(spec: Listing without SKU)`, `(spec: Unlink)` and `(spec: Photo changes on Mercado Libre)`
- [x] 6.2 Slice `features/sync-listing` (`desiredListing`, a fresh `GET`, a `PUT` only when needed, `sync_events`), wired as inventory's `StockChanged` for linked products, and the photo port wired to `meli_listings`. Verify unit tests for every row of the decision 3 table, plus `(spec: Mercado Libre refuses the update)`: the stock stands, the error is logged, and a retry works
- [x] 6.3 Slice `features/apply-sale` (one unit of work: insert the order with `on conflict do nothing`, exit through the inventory gateway, or flag), then `SyncListing` after commit. Verify `(spec: Sale of a linked perfume)`, `(spec: Sale with no physical stock left)` and `(spec: Sale of an archived product)` in unit tests, and `(spec: Same order seen twice)` in an integration test that applies the same order twice at once and gets one movement
- [x] 6.4 Slice `features/poll-orders` (cursor minus 1 h, paging, apply or flag, advance the cursor) and its triggers: `src/instrumentation.ts` (dev interval, Node only, skipped when the integration is off), `src/app/api/meli/sync/route.ts` (Bearer `CRON_SECRET`), and the "Buscar ventas ahora" action. Verify `(spec: Polling finds a sale)` and `(spec: Search now)` with the fake API and a `FixedClock`, plus a 401 without the secret
- [x] 6.5 Webhook `src/app/api/meli/notificaciones/route.ts`: answers 200 at once, then `after()` → directory lookup → `GET /orders/{id}` → `ApplySale` as the owner. Verify `(spec: Notification for a sale)` and `(spec: Notification for another seller)` in route tests, and a response time under 500 ms with a slow fake API
- [x] 6.6 Page `/integraciones`:
  - listings with photo, SKU, status, link state and actions (link, unlink, create product, "con variantes, no soportada");
  - flagged sales and cancellations;
  - the log with the last sync time;
  - "Importar publicaciones", "Buscar ventas ahora", and a retry on failed listing updates.

  Add it to `NAV`. Verify `(spec: Reviewing what happened)` on the query, then check in the browser with the fake API wired by `MELI_FAKE=1` (dev only)
- [x] 6.7 Update `CLAUDE.md` (the marketplace context, the privileged account directory as the only `getDb` use at request time, the hard rule "AMIR only writes a listing's quantity and status"), `.claude/context/marketplace.md` (API facts with source URLs, the listing-state table, triggers, tokens) and the README (Devcenter setup, env vars, `pg_cron` SQL). Verify every `CLAUDE.md` probe returns what it claims and `pnpm check` passes

## 7. Real account

- [ ] 7.1 Once the Mercado Libre app is approved: connect over HTTPS locally (or as task 1.1 decided), import listings, and check the SKU matches against the real catalogue. Verify the integrations page lists every active or paused listing, with photos
- [ ] 7.2 A real sale test with the owner: sell one unit of a listing whose product has at least 2 bottles, using a cheap listing or a second account. Verify that one "Venta ML" movement appears, the stock drops by 1, and the listing is back at 1 and active within 10 minutes. Record the result in `.claude/context/marketplace.md`
- [ ] 7.3 After `inventory-mvp` is deployed: set the Vercel env vars, add the production redirect URI, the notifications URL and the `orders_v2` topic in the Devcenter, and schedule `pg_cron` to call `/api/meli/sync` every 5 minutes. Verify a notification for a real sale is applied in production and appears in the log

## 8. No SKUs: link by name

- [x] 8.1 Inventory: SKU optional and hidden (domain, migration dropping NOT NULL, forms, tables, search, product page); the edit form keeps a stored SKU untouched. Verify the renamed scenario tests `(spec: Missing name)`, `(spec: Search by part of the name or brand)`, `(spec: Product created)` pass
- [x] 8.2 Marketplace: `suggestByName` replaces `matchBySku` (name and brand in the title, size and concentration to break ties, nothing when ambiguous); import no longer links by itself; the integrations page offers the suggestion preselected with one "Vincular" click; creating from a listing reads concentration and size from the title and asks no SKU. Verify `(spec: Matching name)`, `(spec: Size tells two presentations apart)`, `(spec: No match)`, `(spec: Ambiguous match)`, `(spec: Product already linked)`, `(spec: Create product from listing)`
- [x] 8.3 `pnpm check` passes, the docs drop "link by SKU", and the flow works in the browser with the fake Mercado Libre
