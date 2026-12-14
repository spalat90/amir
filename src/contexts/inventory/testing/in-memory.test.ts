import { describe, expect, it } from "vitest";
import { Product } from "../domain/product";
import { NOW, OWNER, PRODUCT, fields } from "../domain/test-helpers";
import { InMemoryInventory } from "./in-memory";

describe("InMemoryInventory", () => {
  it("rolls a failed unit of work back, like a transaction", async () => {
    const inventory = new InMemoryInventory();
    await inventory.run(async ({ products, stock }) => {
      await products.add(Product.create(PRODUCT, OWNER, fields(), NOW));
      await stock.open(PRODUCT, 10, NOW);
    });

    await expect(
      inventory.run(async ({ stock }) => {
        await stock.set(PRODUCT, 3, NOW);
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");

    expect(await inventory.repos.stock.current(PRODUCT)).toBe(10);
  });
});
