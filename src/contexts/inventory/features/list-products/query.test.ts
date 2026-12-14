import { describe, expect, it } from "vitest";
import { inventoryWorld } from "../../testing/fixtures";
import { ListProducts } from "./query";

describe("ListProducts", () => {
  it("labels each product's stock status (spec: Status from stock and minimum)", async () => {
    const { deps, create } = inventoryWorld();
    await create({ sku: "A", name: "A", minStock: "2" }, "0");
    await create({ sku: "B", name: "B", minStock: "2" }, "2");
    await create({ sku: "C", name: "C", minStock: "2" }, "3");
    await create({ sku: "D", name: "D", minStock: "" }, "1");
    const rows = await new ListProducts(deps).execute({ search: "", archived: false });
    expect(rows.map((r) => [r.sku, r.statusLabel])).toEqual([
      ["A", "Sin stock"],
      ["B", "Stock bajo"],
      ["C", "En stock"],
      ["D", "En stock"],
    ]);
  });

  it("finds by part of the name or the brand, any case (spec: Search by part of the name or brand)", async () => {
    const { deps, create } = inventoryWorld();
    await create({ sku: "", name: "Perfume Y", brand: "Marca X" });
    await create({ sku: "", name: "Agua Z", brand: "Otra" });
    const search = async (term: string) => (await new ListProducts(deps).execute({ search: term, archived: false })).map((r) => r.name);
    expect(await search("PERFUME y")).toEqual(["Perfume Y"]);
    expect(await search("marca x")).toEqual(["Perfume Y"]);
  });
});
