import { FixedClock } from "@/shared/kernel/clock";
import type { OwnerId } from "@/shared/kernel/owner";
import type { RemoteListing } from "../domain/listing";
import { remoteListing } from "../domain/test-helpers";
import { ApplySale } from "../features/apply-sale/use-case";
import { ImportListings } from "../features/import-listings/use-case";
import { PollOrders } from "../features/poll-orders/use-case";
import { SyncListing } from "../features/sync-listing/use-case";
import { FakeMercadoLibre } from "./fake-mercadolibre";
import { InMemoryMarketplace } from "./in-memory";

export const OWNER = "11111111-1111-4111-8111-111111111111" as OwnerId;

/** A connected seller with a fake Mercado Libre, an in-memory marketplace and stand-in inventory. */
export async function marketplaceWorld() {
  const store = new InMemoryMarketplace();
  const meli = new FakeMercadoLibre();
  const clock = new FixedClock(new Date("2026-12-13T15:00:00Z"));
  const deps = { unit: store, clock, ownerId: OWNER };
  await store.repos.accounts.connect(
    { ownerId: OWNER, sellerId: meli.seller.sellerId, nickname: meli.seller.nickname, tokens: { accessToken: "a", refreshToken: "r", expiresAt: new Date(Date.UTC(2100, 0, 1)) } },
    clock.now(),
  );
  const syncListing = new SyncListing({ ...deps, api: meli });
  const applySale = new ApplySale({ ...deps, syncListing: (id) => syncListing.execute(id) });
  const poll = new PollOrders({ ...deps, api: meli, applySale });

  /** A product with stock, its listing on Mercado Libre at 1 unit, imported and linked by the owner. */
  const linkedPerfume = async (name: string, stock: number, overrides: Partial<RemoteListing> = {}) => {
    const productId = store.addProduct(name, stock);
    const listing = remoteListing({ title: `${name} Eau De Parfum 50 Ml`, sku: null, ...overrides });
    meli.addListing(listing);
    await new ImportListings({ ...deps, api: meli }).execute();
    await store.repos.listings.link(listing.itemId, productId);
    return { productId, itemId: listing.itemId };
  };

  return { store, meli, clock, deps, syncListing, applySale, poll, linkedPerfume };
}
