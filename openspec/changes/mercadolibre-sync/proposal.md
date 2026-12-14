# Proposal

## Why

The seller publishes every perfume on Mercado Libre with **one unit**, however many bottles they
own. When it sells, they reactivate the listing by hand so the next sale is invoiced separately.
They keep the real count in their head. AMIR now holds the physical stock (`inventory-mvp`), so it
can close that loop:

- a Mercado Libre sale takes one bottle off the physical stock;
- the listing comes back with one unit while bottles remain;
- each perfume shows its listing's photo.

This reverses a non-goal of the original brief ("no automatic updating of Mercado Libre
listings"). The seller asked for it, and the only write AMIR makes is the one they do by hand
today: set a listing back to one unit, or let it stay paused.

## What Changes

- **Connect Mercado Libre**: Settings (`/ajustes`) gets a "Conectar Mercado Libre" button that
  runs the OAuth flow. Tokens are stored encrypted and refreshed automatically. The account can
  also be disconnected. There is one connected seller account per owner.
- **Import and link listings** (`/integraciones`): AMIR reads the seller's listings (active,
  paused and out of stock) and links each to the product with the same SKU. Unmatched listings are
  shown so the owner can link them to an existing product or create the product from the
  listing, with SKU, name and photo prefilled. A product links to at most one listing. **AMIR
  never creates or deletes listings.**
- **Photos**: a linked product shows its listing's main picture (the URL Mercado Libre serves)
  in the inventory table, the product page and the movements. It refreshes on each import. Products
  without a listing show a placeholder.
- **Sales**:
  - When an order for a linked listing is paid, AMIR records an OUT movement on the physical stock
    with the reason "Venta ML #<order>", once per order, however often the sale is seen.
  - If bottles remain, AMIR sets the listing back to one unit and active. At 0 it leaves the
    listing paused.
  - Sales are detected by polling Mercado Libre every few minutes and on demand ("Buscar ventas
    ahora"). The `orders_v2` webhook reaches the same handler once the app is deployed with a
    public URL.
- **Keeping the listing in line with the stock**: the listing reflects whether there is a bottle
  to sell. After any change to a linked product's physical stock (a sale, a manual entry, exit or
  adjustment), AMIR sets the listing to one unit and active when stock is above 0, and pauses it
  when stock reaches 0. Assumption, derived from the seller's workflow: a bottle sold in person
  must not stay listed online.
- **Visibility**: each sync, sale and listing update the integration makes is recorded with its
  result. `/integraciones` shows the last sync, the errors (an expired connection, a listing
  Mercado Libre refused to reactivate) and a retry button.
- **Out of scope**: creating, editing or closing listings (price, title, photos); listings with
  variations (shown as "con variantes, no soportada" and left unlinked); cancellations and
  returns restocking automatically (a cancelled order after its sale is flagged for the owner to
  adjust by hand); multiple Mercado Libre accounts; Mercado Libre sites other than Argentina (MLA).

## Capabilities

### New Capabilities
- `mercadolibre-connection`: Connecting and disconnecting the owner's Mercado Libre seller account, token storage and refresh, and what happens when the connection is lost.
- `listing-link`: Importing the seller's listings, linking them to products by SKU or by hand, creating products from listings, and showing each listing's photo.
- `marketplace-sales`: Turning paid Mercado Libre orders into stock movements exactly once, keeping each linked listing at one unit while stock remains (paused at zero), sale detection by polling and webhook, and the sync log.

### Modified Capabilities
<!-- inventory-mvp is not archived yet, so openspec/specs/ is empty. The stock rules it defines
     (never negative, a movement for every change, archived products take no movements) apply
     to sales unchanged; nothing in them is modified. -->

## Impact

- **New context** `src/contexts/marketplace/`: domain (listing, link, sale, the listing-quantity
  rule), ports (`MercadoLibreApi`, `TokenStore`, repositories) and adapters (`MercadoLibreHttpApi`
  over `fetch`, Drizzle repositories in schema `marketplace`). It reaches `inventory` only through
  `inventory/public-api.ts`, which gains: find products by SKU, create a product, record a sale
  movement, read stock, and an "after stock change" hook.
- **Database**: schema `marketplace` (`meli_accounts`, `meli_listings`, `meli_orders`,
  `sync_events`) with RLS like `inventory`. Tokens are encrypted with a server-only key.
- **Config**: `MELI_CLIENT_ID`, `MELI_CLIENT_SECRET`, `MELI_REDIRECT_URI`, `TOKEN_ENCRYPTION_KEY`
  (server-only), plus `CRON_SECRET` for the deployed poller.
- **Routes**: `/ajustes`, `/integraciones`, `/api/meli/callback` (OAuth),
  `/api/meli/notificaciones` (webhook), `/api/meli/sync` (cron or manual trigger).
- **External**: a Mercado Libre application created by the owner in the Devcenter, with the
  redirect URI and, once deployed, the notifications URL and the `orders_v2` topic. On Vercel, a
  cron job calls the poller.
- **Images**: `next.config.ts` allows Mercado Libre's image host for `next/image`.
