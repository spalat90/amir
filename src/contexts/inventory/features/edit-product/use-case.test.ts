import { describe, expect, it } from "vitest";
import { input } from "../../domain/test-helpers";
import { inventoryWorld } from "../../testing/fixtures";
import { EditProduct } from "./use-case";

describe("EditProduct", () => {
  it("changes the minimum and leaves stock and history alone (spec: Editing the minimum stock)", async () => {
    const { inventory, deps, create } = inventoryWorld();
    const id = await create({ minStock: "2" }, "6");
    const before = inventory.state.movements.length;

    expect(await new EditProduct(deps).execute({ productId: id, fields: input({ minStock: "5" }) })).toEqual({ ok: true, value: undefined });

    expect((await inventory.repos.products.find(id))!.snapshot().minStock).toBe(5);
    expect(await inventory.repos.stock.current(id)).toBe(6);
    expect(inventory.state.movements).toHaveLength(before);
  });

  it("refuses a SKU another product has, keeping its own (spec: Editing to a taken stored SKU)", async () => {
    const { inventory, deps, create } = inventoryWorld();
    await create({ sku: "A-1" });
    const id = await create({ sku: "B-2" });
    expect(await new EditProduct(deps).execute({ productId: id, fields: input({ sku: "a-1" }) })).toEqual({
      ok: false,
      error: { kind: "sku-taken" },
    });
    expect((await inventory.repos.products.find(id))!.snapshot().sku).toBe("B-2");
  });

  it("says a missing product is not found", async () => {
    const { deps } = inventoryWorld();
    const result = await new EditProduct(deps).execute({ productId: "00000000-0000-4000-8000-000000000000" as never, fields: input() });
    expect(result).toEqual({ ok: false, error: { kind: "not-found" } });
  });
});
