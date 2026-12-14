import { describe, expect, it } from "vitest";
import { OWNER, input } from "../../domain/test-helpers";
import { inventoryWorld } from "../../testing/fixtures";
import { CreateProduct } from "./use-case";

describe("CreateProduct", () => {
  it("creates the product and its inventory record (spec: Product created)", async () => {
    const { inventory, create } = inventoryWorld();
    const id = await create({}, "3");
    expect(await inventory.repos.products.find(id)).not.toBeNull();
    expect(await inventory.repos.stock.current(id)).toBe(3);
  });

  it("keeps two sizes of one perfume apart (spec: Two sizes are two products)", async () => {
    const { inventory, create } = inventoryWorld();
    const fifty = await create({ sku: "XY-EDP-50", sizeMl: "50" }, "2");
    const hundred = await create({ sku: "XY-EDP-100", sizeMl: "100" }, "5");
    expect(await inventory.repos.stock.current(fifty)).toBe(2);
    expect(await inventory.repos.stock.current(hundred)).toBe(5);
  });

  it("records the initial stock as an INITIAL movement (spec: Initial stock above zero)", async () => {
    const { inventory, create } = inventoryWorld();
    const id = await create({}, "12");
    expect(await inventory.repos.movements.forProduct(id, 10)).toMatchObject([
      { type: "INITIAL", delta: 12, previousStock: 0, newStock: 12, userId: OWNER },
    ]);
  });

  it("starts at zero with no movement when no stock is given (spec: Initial stock of zero)", async () => {
    const { inventory, create } = inventoryWorld();
    const id = await create({}, "");
    expect(await inventory.repos.stock.current(id)).toBe(0);
    expect(await inventory.repos.movements.forProduct(id, 10)).toEqual([]);
  });

  it("rejects a stored SKU the owner already uses, creating nothing", async () => {
    const { inventory, deps, create } = inventoryWorld();
    await create({ sku: "XY-EDP-50" }, "1");
    const result = await new CreateProduct(deps).execute({ ownerId: OWNER, fields: input({ sku: " xy-edp-50 " }), initialStock: "4" });
    expect(result).toEqual({ ok: false, error: { kind: "sku-taken" } });
    expect(inventory.state.products.size).toBe(1);
    expect(inventory.state.movements).toHaveLength(1);
  });

  it("refuses an initial stock that is not a whole number", async () => {
    const { deps } = inventoryWorld();
    expect(await new CreateProduct(deps).execute({ ownerId: OWNER, fields: input(), initialStock: "-3" })).toEqual({
      ok: false,
      error: { kind: "invalid-initial-stock" },
    });
  });
});

describe("CreateProduct without SKUs", () => {
  it("creates any number of products without a SKU", async () => {
    const { inventory, create } = inventoryWorld();
    await create({ sku: "", name: "Perfume A" });
    await create({ sku: "", name: "Perfume B" });
    expect(inventory.state.products.size).toBe(2);
  });
});
