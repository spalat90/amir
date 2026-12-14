import { describe, expect, it } from "vitest";
import { OWNER } from "../../domain/test-helpers";
import { inventoryWorld } from "../../testing/fixtures";
import { ChangeStock, type ChangeStockInput } from "./use-case";

const change = (overrides: Partial<ChangeStockInput> & Pick<ChangeStockInput, "productId">): ChangeStockInput => ({
  ownerId: OWNER,
  kind: "in",
  quantity: "1",
  reason: "",
  ...overrides,
});

describe("ChangeStock", () => {
  it("writes the stock and its movement together (spec: No change without a movement)", async () => {
    const { inventory, deps, create } = inventoryWorld();
    const id = await create({}, "10");
    const use = new ChangeStock(deps);

    await use.execute(change({ productId: id, kind: "in", quantity: "5" }));
    await use.execute(change({ productId: id, kind: "out", quantity: "4", reason: "venta en local" }));
    await use.execute(change({ productId: id, kind: "set", quantity: "7" }));

    expect(await inventory.repos.stock.current(id)).toBe(7);
    const history = inventory.state.movements.filter((m) => m.productId === id);
    expect(history.map((m) => [m.type, m.delta, m.previousStock, m.newStock])).toEqual([
      ["INITIAL", 10, 0, 10],
      ["IN", 5, 10, 15],
      ["OUT", -4, 15, 11],
      ["ADJUSTMENT", -4, 11, 7],
    ]);
    // Each movement starts where the previous one ended.
    for (let i = 1; i < history.length; i++) expect(history[i].previousStock).toBe(history[i - 1].newStock);
  });

  it("leaves everything as it was when saving the movement fails (spec: Failure while saving)", async () => {
    const { inventory, deps, create } = inventoryWorld();
    const id = await create({}, "10");
    inventory.failNextAppend = true;

    await expect(new ChangeStock(deps).execute(change({ productId: id, kind: "out", quantity: "3" }))).rejects.toThrow();

    expect(await inventory.repos.stock.current(id)).toBe(10);
    expect(inventory.state.movements).toHaveLength(1);
  });

  it("refuses more than the stock, changing nothing", async () => {
    const { inventory, deps, create } = inventoryWorld();
    const id = await create({}, "3");
    expect(await new ChangeStock(deps).execute(change({ productId: id, kind: "out", quantity: "5" }))).toEqual({
      ok: false,
      error: { kind: "insufficient", available: 3 },
    });
    expect(await inventory.repos.stock.current(id)).toBe(3);
  });

  it("refuses a quantity that is not a whole number, including a negative count", async () => {
    const { deps, create } = inventoryWorld();
    const id = await create({}, "3");
    for (const quantity of ["-1", "1.5", "", "abc"]) {
      expect(await new ChangeStock(deps).execute(change({ productId: id, kind: "set", quantity }))).toEqual({
        ok: false,
        error: { kind: "invalid-quantity" },
      });
    }
  });

  it("says an unknown product is not found", async () => {
    const { deps } = inventoryWorld();
    expect(await new ChangeStock(deps).execute(change({ productId: "00000000-0000-4000-8000-000000000000" as never }))).toEqual({
      ok: false,
      error: { kind: "not-found" },
    });
  });
});

describe("ChangeStock and its listener", () => {
  it("tells the listener once, after the commit, with the new stock", async () => {
    const { deps, create } = inventoryWorld();
    const id = await create({}, "5");
    const calls: [string, number][] = [];
    const use = new ChangeStock({ ...deps, stockChanged: { afterCommit: async (p, s) => void calls.push([p, s]) } });

    await use.execute(change({ productId: id, kind: "out", quantity: "2" }));
    await use.execute(change({ productId: id, kind: "out", quantity: "50" }));

    expect(calls).toEqual([[id, 3]]);
  });

  it("keeps the change when the listener fails", async () => {
    const { inventory, deps, create } = inventoryWorld();
    const id = await create({}, "5");
    const use = new ChangeStock({
      ...deps,
      stockChanged: {
        afterCommit: async () => {
          throw new Error("Mercado Libre down");
        },
      },
    });
    expect((await use.execute(change({ productId: id, kind: "out", quantity: "1" }))).ok).toBe(true);
    expect(await inventory.repos.stock.current(id)).toBe(4);
  });
});
