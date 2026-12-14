import { describe, expect, it } from "vitest";
import { marketplaceWorld } from "../../testing/world";

describe("SyncListing", () => {
  it("does nothing when the listing is already right (spec: Listing already right)", async () => {
    const { meli, syncListing, linkedPerfume } = await marketplaceWorld();
    const { productId } = await linkedPerfume("A", 3);
    expect(await syncListing.execute(productId)).toEqual({ ok: true, value: "none" });
    expect(meli.writes).toEqual([]);
  });

  it("reactivates a restocked product's paused listing (spec: Restocked in AMIR)", async () => {
    const { meli, store, syncListing, linkedPerfume } = await marketplaceWorld();
    const { productId, itemId } = await linkedPerfume("A", 0, { status: "paused", subStatus: ["out_of_stock"], availableQuantity: 0 });
    store.product(productId).stock = 2;
    expect(await syncListing.execute(productId)).toEqual({ ok: true, value: "activated" });
    expect(meli.writes).toEqual([{ itemId, quantity: 1 }]);
  });

  it("pauses the listing when stock reaches zero in AMIR (spec: Sold in person)", async () => {
    const { meli, store, syncListing, linkedPerfume } = await marketplaceWorld();
    const { productId, itemId } = await linkedPerfume("A", 1);
    store.product(productId).stock = 0;
    expect(await syncListing.execute(productId)).toEqual({ ok: true, value: "paused" });
    expect(meli.writes).toEqual([{ itemId, quantity: 0 }]);
  });

  it("leaves a listing the seller paused alone (spec: Paused by the seller)", async () => {
    const { meli, syncListing, linkedPerfume } = await marketplaceWorld();
    const { productId } = await linkedPerfume("A", 4, { status: "paused", subStatus: [], availableQuantity: 1 });
    expect(await syncListing.execute(productId)).toEqual({ ok: true, value: "none" });
    expect(meli.writes).toEqual([]);
  });

  it("logs a refusal, keeps the stock, and works on retry (spec: Mercado Libre refuses the update)", async () => {
    const { meli, store, syncListing, linkedPerfume } = await marketplaceWorld();
    const { productId, itemId } = await linkedPerfume("A", 0, { status: "paused", subStatus: ["out_of_stock"], availableQuantity: 0 });
    store.product(productId).stock = 3;
    meli.refuse.set(itemId, "Item under review");

    const first = await syncListing.execute(productId);

    expect(first).toEqual({ ok: false, error: { kind: "rejected", message: "Item under review" } });
    expect(store.product(productId).stock).toBe(3);
    expect(store.state.events.at(-1)).toMatchObject({ kind: "error", itemId, message: expect.stringContaining("Item under review") });
    expect(await syncListing.execute(productId)).toEqual({ ok: true, value: "activated" });
  });

  it("skips a product without a listing", async () => {
    const { store, syncListing } = await marketplaceWorld();
    expect(await syncListing.execute(store.addProduct("X", 2))).toEqual({ ok: true, value: "not-linked" });
  });
});
