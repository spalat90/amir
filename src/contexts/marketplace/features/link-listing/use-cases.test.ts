import { describe, expect, it } from "vitest";
import { remoteListing } from "../../domain/test-helpers";
import { marketplaceWorld } from "../../testing/world";
import { ImportListings } from "../import-listings/use-case";
import { CreateProductFromListing, LinkListing, UnlinkListing } from "./use-cases";

async function withUnlinked(overrides = {}) {
  const world = await marketplaceWorld();
  const listing = remoteListing({ sku: null, title: "Agua Z Eau De Toilette 100 Ml", ...overrides });
  world.meli.addListing(listing);
  await new ImportListings({ ...world.deps, api: world.meli }).execute();
  return { ...world, itemId: listing.itemId };
}

describe("linking by hand", () => {
  it("links a listing to a product (spec: Manual link)", async () => {
    const { store, deps, itemId } = await withUnlinked();
    const productId = store.addProduct("Otro perfume", 2);
    expect(await new LinkListing(deps).execute({ itemId, productId })).toEqual({ ok: true, value: undefined });
    expect(await store.repos.listings.byProduct(productId)).toMatchObject({ itemId });
  });

  it("creates the product from the listing's title, concentration and size (spec: Create product from listing)", async () => {
    const { store, deps, itemId } = await withUnlinked();
    const created = await new CreateProductFromListing(deps).execute({ itemId, initialStock: "3" });
    expect(created.ok).toBe(true);
    const product = created.ok ? store.product(created.value) : null;
    expect(product).toMatchObject({ name: "Agua Z Eau De Toilette 100 Ml", concentration: "edt", sizeMl: 100, stock: 3 });
    expect(store.state.listings.get(itemId)?.productId).toBe(product?.id);
  });

  it("stops applying sales after unlinking (spec: Unlink)", async () => {
    const { store, meli, clock, deps, applySale, linkedPerfume } = await marketplaceWorld();
    const { productId, itemId } = await linkedPerfume("Perfume A", 3);
    await new UnlinkListing(deps).execute({ itemId });
    await applySale.execute(meli.sell(itemId, "3001", clock.now()));
    expect(store.product(productId).stock).toBe(3);
  });

  it("refuses listings with variations", async () => {
    const { store, deps, itemId } = await withUnlinked({ hasVariations: true });
    expect(await new LinkListing(deps).execute({ itemId, productId: store.addProduct("Otro", 1) })).toEqual({ ok: false, error: { kind: "variations" } });
  });
});
