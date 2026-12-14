import { describe, expect, it } from "vitest";
import { remoteListing } from "../../domain/test-helpers";
import { marketplaceWorld } from "../../testing/world";
import { ImportListings } from "./use-case";

describe("ImportListings", () => {
  it("lists every active or paused listing, closed ones left out (spec: First import)", async () => {
    const { store, meli, deps } = await marketplaceWorld();
    for (let i = 0; i < 40; i++) meli.addListing(remoteListing({ sku: `S-${i}`, status: i % 2 ? "active" : "paused" }));
    meli.addListing(remoteListing({ status: "closed" }));
    expect(await new ImportListings({ ...deps, api: meli }).execute()).toEqual({ ok: true, value: { imported: 40 } });
    expect(store.state.listings.size).toBe(40);
  });

  it("refreshes titles and pictures without duplicates (spec: Re-import) (spec: Photo changes on Mercado Libre)", async () => {
    const { store, meli, deps, linkedPerfume } = await marketplaceWorld();
    const { productId, itemId } = await linkedPerfume("A", 2);
    meli.addListing({ ...meli.listingsById.get(itemId)!, title: "Nuevo título", pictureUrl: "https://http2.mlstatic.com/NUEVA.jpg" });
    await new ImportListings({ ...deps, api: meli }).execute();
    expect(store.state.listings.size).toBe(1);
    expect(store.state.listings.get(itemId)).toMatchObject({ title: "Nuevo título", productId });
    expect(await store.repos.listings.pictures([productId])).toEqual(new Map([[productId, "https://http2.mlstatic.com/NUEVA.jpg"]]));
  });

  it("links nothing by itself: the owner confirms each suggestion", async () => {
    const { store, meli, deps } = await marketplaceWorld();
    store.addProduct("Perfume Y", 2);
    meli.addListing(remoteListing({ itemId: "MLA1", title: "Perfume Y Eau De Parfum 50 Ml", sku: null }));
    await new ImportListings({ ...deps, api: meli }).execute();
    expect(store.state.listings.get("MLA1")?.productId).toBeNull();
  });
});
