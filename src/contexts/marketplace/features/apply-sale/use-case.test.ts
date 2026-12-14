import { describe, expect, it } from "vitest";
import { remoteListing } from "../../domain/test-helpers";
import { marketplaceWorld } from "../../testing/world";

describe("ApplySale", () => {
  it("takes the sold bottle off and reactivates the listing (spec: Sale of a linked perfume)", async () => {
    const { meli, store, clock, applySale, linkedPerfume } = await marketplaceWorld();
    const { productId, itemId } = await linkedPerfume("XY-EDP-50", 4);

    await applySale.execute(meli.sell(itemId, "2001", clock.now()));

    expect(store.product(productId).stock).toBe(3);
    expect(store.product(productId).movements).toEqual([{ delta: -1, reason: "Venta ML #2001" }]);
    // Mercado Libre paused it at 0 units; AMIR put it back to 1 (spec: Sold, bottles remain (reactivation)).
    expect(meli.listingsById.get(itemId)).toMatchObject({ status: "active", availableQuantity: 1 });
  });

  it("leaves the listing paused after the last bottle (spec: Sold, last bottle)", async () => {
    const { meli, store, clock, applySale, linkedPerfume } = await marketplaceWorld();
    const { productId, itemId } = await linkedPerfume("A", 1);
    await applySale.execute(meli.sell(itemId, "2001", clock.now()));
    expect(store.product(productId).stock).toBe(0);
    expect(meli.listingsById.get(itemId)).toMatchObject({ status: "paused", subStatus: ["out_of_stock"] });
    expect(meli.writes).toEqual([]);
  });

  it("applies an order once, however often it is seen (spec: Same order seen twice)", async () => {
    const { meli, store, clock, applySale, linkedPerfume } = await marketplaceWorld();
    const { productId, itemId } = await linkedPerfume("A", 4);
    const order = meli.sell(itemId, "2001", clock.now());
    await applySale.execute(order);
    await applySale.execute(order);
    expect(store.product(productId).movements).toHaveLength(1);
  });

  it("flags a sale with no physical stock left, recording no movement (spec: Sale with no physical stock left)", async () => {
    const { meli, store, clock, applySale, linkedPerfume } = await marketplaceWorld();
    const { productId, itemId } = await linkedPerfume("A", 0);
    expect(await applySale.execute(meli.sell(itemId, "2001", clock.now()))).toEqual({ applied: 0, flagged: 1 });
    expect(store.product(productId)).toMatchObject({ stock: 0, movements: [] });
    expect(await store.repos.orders.needingAttention(5)).toMatchObject([{ orderId: "2001", status: "flagged", flagReason: "Vendido sin stock en AMIR" }]);
  });

  it("flags a sale of an archived product (spec: Sale of an archived product)", async () => {
    const { meli, store, clock, applySale, linkedPerfume } = await marketplaceWorld();
    const { productId, itemId } = await linkedPerfume("A", 3);
    store.product(productId).archived = true;
    await applySale.execute(meli.sell(itemId, "2001", clock.now()));
    expect(store.product(productId).stock).toBe(3);
    expect(await store.repos.orders.needingAttention(5)).toMatchObject([{ status: "flagged", flagReason: "Vendido, pero el producto está archivado" }]);
  });

  it("records a sale of an unlinked listing without touching stock (spec: Order for an unlinked listing)", async () => {
    const { meli, store, clock, applySale } = await marketplaceWorld();
    meli.addListing(remoteListing({ itemId: "MLA9", sku: null }));
    await applySale.execute(meli.sell("MLA9", "2001", clock.now()));
    expect(await store.repos.orders.needingAttention(5)).toMatchObject([{ orderId: "2001", status: "unlinked" }]);
  });

  it("waits for an unpaid order", async () => {
    const { meli, store, clock, applySale, linkedPerfume } = await marketplaceWorld();
    const { productId, itemId } = await linkedPerfume("A", 3);
    const order = { ...meli.sell(itemId, "2001", clock.now()), status: "payment_in_process" };
    expect(await applySale.execute(order)).toEqual({ applied: 0, flagged: 0 });
    expect(store.product(productId).stock).toBe(3);
    expect(await applySale.execute({ ...order, status: "paid" })).toEqual({ applied: 1, flagged: 0 });
  });

  it("flags a cancellation without restocking (spec: Cancelled after the sale)", async () => {
    const { meli, store, clock, applySale, linkedPerfume } = await marketplaceWorld();
    const { productId, itemId } = await linkedPerfume("A", 3);
    const order = meli.sell(itemId, "2001", clock.now());
    await applySale.execute(order);
    await applySale.execute({ ...order, status: "cancelled" });
    expect(store.product(productId).stock).toBe(2);
    expect(await store.repos.orders.needingAttention(5)).toMatchObject([
      { orderId: "2001", status: "cancelled_after_sale", flagReason: "Venta cancelada: revisá si volvió el perfume" },
    ]);
  });
});
