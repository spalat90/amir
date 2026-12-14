import { describe, expect, it } from "vitest";
import { OWNER } from "../../domain/test-helpers";
import { inventoryWorld } from "../../testing/fixtures";
import { ChangeStock } from "../change-stock/use-case";
import { RecentMovements } from "./query";

describe("RecentMovements", () => {
  it("lists the latest movements across products, naming each product (spec: Recent movements across products)", async () => {
    const { deps, clock, create } = inventoryWorld();
    const a = await create({ sku: "A-1", name: "Perfume A" }, "5");
    await create({ sku: "B-1", name: "Perfume B" }, "2");
    clock.advance(1000);
    await new ChangeStock(deps).execute({ ownerId: OWNER, productId: a, kind: "out", quantity: "1", reason: "" });

    const recent = await new RecentMovements(deps).execute();

    expect(recent.map((m) => [m.productSku, m.productName, m.type, m.delta])).toEqual([
      ["A-1", "Perfume A", "OUT", -1],
      ["B-1", "Perfume B", "INITIAL", 2],
      ["A-1", "Perfume A", "INITIAL", 5],
    ]);
  });
});
