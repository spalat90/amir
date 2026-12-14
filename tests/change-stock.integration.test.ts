import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/server/db";
import { OwnerUnitOfWork } from "@/server/unit-of-work";
import { FixedClock } from "@/shared/kernel/clock";
import { ownerId } from "@/shared/kernel/owner";
import { closeDb } from "@/server/db";
import { resetDatabase } from "./db";
import { asTestOwner, type TestOwner } from "./owners";
import type { InventoryRepos } from "@/contexts/inventory/domain/ports";
import type { ProductId } from "@/contexts/inventory/domain/product";
import { input } from "@/contexts/inventory/domain/test-helpers";
import { inventoryRepositories } from "@/contexts/inventory/infrastructure/drizzle-repositories";
import { CreateProduct } from "@/contexts/inventory/features/create-product/use-case";
import { ChangeStock } from "@/contexts/inventory/features/change-stock/use-case";

const clock = new FixedClock(new Date("2026-12-13T15:00:00Z"));

function unitFor(owner: TestOwner, bind: (tx: Db) => InventoryRepos = inventoryRepositories) {
  return new OwnerUnitOfWork(ownerId(owner.id), bind);
}

async function productWith(owner: TestOwner, stock: number): Promise<ProductId> {
  const created = await new CreateProduct({ unit: unitFor(owner), clock }).execute({
    ownerId: ownerId(owner.id),
    fields: input(),
    initialStock: String(stock),
  });
  if (!created.ok) throw new Error(JSON.stringify(created.error));
  return created.value;
}

/** Holds the row lock for a while once taken, so a concurrent change has to queue behind it. */
const slowLock = (tx: Db): InventoryRepos => {
  const repos = inventoryRepositories(tx);
  const lock = repos.stock.lock.bind(repos.stock);
  repos.stock.lock = async (id) => {
    const level = await lock(id);
    await new Promise((resolve) => setTimeout(resolve, 150));
    return level;
  };
  return repos;
};

const history = (owner: TestOwner, id: ProductId) =>
  owner.run(async (tx) => {
    const repos = inventoryRepositories(tx);
    return { stock: await repos.stock.current(id), movements: (await repos.movements.forProduct(id, 50)).reverse() };
  });

beforeEach(resetDatabase);
afterAll(closeDb);

describe("ChangeStock against PostgreSQL", () => {
  it("records a movement for every change (spec: No change without a movement)", async () => {
    const owner = await asTestOwner();
    const id = await productWith(owner, 10);
    const use = new ChangeStock({ unit: unitFor(owner), clock });
    await use.execute({ ownerId: ownerId(owner.id), productId: id, kind: "in", quantity: "5", reason: "" });
    await use.execute({ ownerId: ownerId(owner.id), productId: id, kind: "set", quantity: "7", reason: "conteo" });

    const { stock, movements } = await history(owner, id);
    expect(stock).toBe(7);
    expect(movements.map((m) => [m.type, m.previousStock, m.newStock])).toEqual([
      ["INITIAL", 0, 10],
      ["IN", 10, 15],
      ["ADJUSTMENT", 15, 7],
    ]);
  });

  it("rolls the stock back when the movement cannot be saved (spec: Failure while saving)", async () => {
    const owner = await asTestOwner();
    const id = await productWith(owner, 10);
    const failingMovements = (tx: Db): InventoryRepos => {
      const repos = inventoryRepositories(tx);
      repos.movements.append = async () => {
        throw new Error("insert into stock_movements failed");
      };
      return repos;
    };

    await expect(
      new ChangeStock({ unit: unitFor(owner, failingMovements), clock }).execute({
        ownerId: ownerId(owner.id),
        productId: id,
        kind: "out",
        quantity: "3",
        reason: "",
      }),
    ).rejects.toThrow("stock_movements");

    const { stock, movements } = await history(owner, id);
    expect(stock).toBe(10);
    expect(movements).toHaveLength(1);
  });

  it("applies two simultaneous exits one after the other (spec: Two exits at once)", async () => {
    const owner = await asTestOwner();
    const id = await productWith(owner, 10);
    const use = new ChangeStock({ unit: unitFor(owner, slowLock), clock });
    const exit = () => use.execute({ ownerId: ownerId(owner.id), productId: id, kind: "out", quantity: "3", reason: "" });

    const results = await Promise.all([exit(), exit()]);

    expect(results.every((r) => r.ok)).toBe(true);
    const { stock, movements } = await history(owner, id);
    expect(stock).toBe(4);
    const exits = movements.filter((m) => m.type === "OUT").map((m) => [m.previousStock, m.newStock]);
    expect(exits.sort((a, b) => b[0] - a[0])).toEqual([
      [10, 7],
      [7, 4],
    ]);
  });

  it("rejects the second of two exits that do not both fit (spec: Two exits that do not both fit)", async () => {
    const owner = await asTestOwner();
    const id = await productWith(owner, 5);
    const use = new ChangeStock({ unit: unitFor(owner, slowLock), clock });
    const exit = () => use.execute({ ownerId: ownerId(owner.id), productId: id, kind: "out", quantity: "3", reason: "" });

    const results = await Promise.all([exit(), exit()]);

    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toEqual({ ok: false, error: { kind: "insufficient", available: 2 } });
    expect((await history(owner, id)).stock).toBe(2);
  });
});
