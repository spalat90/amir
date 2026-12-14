import { describe, expect, it } from "vitest";
import { OWNER } from "../../domain/test-helpers";
import { inventoryWorld } from "../../testing/fixtures";
import { ChangeStock } from "../change-stock/use-case";
import { ListProducts } from "../list-products/query";
import { ArchiveProduct } from "./use-case";

describe("ArchiveProduct", () => {
  it("moves a product to the archived list with its stock (spec: Archived products view)", async () => {
    const { deps, create } = inventoryWorld();
    const id = await create({ sku: "OLD" }, "4");
    await create({ sku: "NEW" }, "1");

    await new ArchiveProduct(deps).execute({ productId: id, archived: true });

    const list = new ListProducts(deps);
    expect((await list.execute({ search: "", archived: false })).map((p) => p.sku)).toEqual(["NEW"]);
    expect(await list.execute({ search: "", archived: true })).toMatchObject([{ sku: "OLD", stock: 4, archived: true }]);
  });

  it("blocks movements while archived and allows them once restored", async () => {
    const { deps, create } = inventoryWorld();
    const id = await create({}, "4");
    const add = () => new ChangeStock(deps).execute({ ownerId: OWNER, productId: id, kind: "in", quantity: "1", reason: "" });

    await new ArchiveProduct(deps).execute({ productId: id, archived: true });
    expect(await add()).toEqual({ ok: false, error: { kind: "archived" } });

    await new ArchiveProduct(deps).execute({ productId: id, archived: false });
    expect((await add()).ok).toBe(true);
  });
});
