import { describe, expect, it } from "vitest";
import { marketplaceWorld } from "../../testing/world";

describe("PollOrders", () => {
  it("finds a paid order without a notification and applies it (spec: Polling finds a sale)", async () => {
    const { meli, store, clock, poll, linkedPerfume } = await marketplaceWorld();
    const { productId, itemId } = await linkedPerfume("A", 4);
    clock.advance(3 * 60_000);
    meli.sell(itemId, "2001", clock.now());
    clock.advance(5 * 60_000);

    expect(await poll.execute()).toEqual({ ok: true, value: { applied: 1, flagged: 0, seen: 1 } });
    expect(store.product(productId).stock).toBe(3);
    expect(meli.listingsById.get(itemId)).toMatchObject({ status: "active", availableQuantity: 1 });
  });

  it("checks now on demand, and again without repeating a sale (spec: Search now)", async () => {
    const { meli, store, clock, poll, linkedPerfume } = await marketplaceWorld();
    const { productId, itemId } = await linkedPerfume("A", 4);
    clock.advance(60_000);
    meli.sell(itemId, "2001", clock.now());
    await poll.execute();
    clock.advance(60_000);
    expect(await poll.execute()).toEqual({ ok: true, value: { applied: 0, flagged: 0, seen: 1 } });
    expect(store.product(productId).stock).toBe(3);
  });

  it("ignores sales from before the account was connected", async () => {
    const { meli, store, clock, poll, linkedPerfume } = await marketplaceWorld();
    const { productId, itemId } = await linkedPerfume("A", 4);
    meli.sell(itemId, "1999", new Date(clock.now().getTime() - 3 * 3600_000));
    await poll.execute();
    expect(store.product(productId).stock).toBe(4);
  });

  it("stops and asks to reconnect when Mercado Libre rejects the credentials (spec: Revoked access)", async () => {
    const { meli, store, poll } = await marketplaceWorld();
    meli.revoked = true;
    expect(await poll.execute()).toEqual({ ok: false, error: { kind: "needs-reauth" } });
    expect((await store.repos.accounts.current())?.status).toBe("needs_reauth");
    expect(await poll.execute()).toEqual({ ok: false, error: { kind: "not-connected" } });
  });
});
