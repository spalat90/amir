import { describe, expect, it } from "vitest";
import { OWNER } from "./domain/test-helpers";
import { createProductFrom, findProductsForMatch, recordExternalExit, stockOf } from "./public-api";
import { inventoryWorld } from "./testing/fixtures";
import { ArchiveProduct } from "./features/archive-product/use-case";

const NOW = new Date("2026-12-13T18:00:00Z");

describe("inventory public API", () => {
  it("takes a sale off the stock with its reason", async () => {
    const { inventory, create } = inventoryWorld();
    const id = await create({}, "4");
    const result = await inventory.run((repos) => recordExternalExit(repos, { productId: id, quantity: 1, reason: "Venta ML #9", userId: OWNER, now: NOW }));
    expect(result).toMatchObject({ ok: true, value: { type: "OUT", delta: -1, previousStock: 4, newStock: 3, reason: "Venta ML #9" } });
    expect(await inventory.run((repos) => stockOf(repos, id))).toBe(3);
  });

  it("returns, never throws, a sale it cannot take", async () => {
    const { inventory, deps, create } = inventoryWorld();
    const empty = await create({ sku: "E" }, "0");
    const archived = await create({ sku: "A" }, "2");
    await new ArchiveProduct(deps).execute({ productId: archived, archived: true });
    const exit = (productId: typeof empty) =>
      inventory.run((repos) => recordExternalExit(repos, { productId, quantity: 1, reason: "x", userId: OWNER, now: NOW }));
    expect(await exit(empty)).toEqual({ ok: false, error: { kind: "insufficient", available: 0 } });
    expect(await exit(archived)).toEqual({ ok: false, error: { kind: "archived" } });
  });

  it("lists active products for matching and creates one from another context's data", async () => {
    const { inventory, create } = inventoryWorld();
    await create({ sku: "", name: "Perfume Y", brand: "Marca X", concentration: "edp", sizeMl: "50" });
    const created = await inventory.run((repos) =>
      createProductFrom(repos, { ownerId: OWNER, name: "Agua Z", concentration: "edt", sizeMl: "100", initialStock: "3", now: NOW }),
    );
    expect(created.ok).toBe(true);
    const products = await inventory.run((repos) => findProductsForMatch(repos));
    expect(products.map((p) => p.label).sort()).toEqual(["Agua Z, EDT 100 ml", "Perfume Y de Marca X, EDP 50 ml"]);
  });
});
