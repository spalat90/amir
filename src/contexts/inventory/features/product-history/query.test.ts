import { describe, expect, it } from "vitest";
import { OWNER } from "../../domain/test-helpers";
import { inventoryWorld } from "../../testing/fixtures";
import { ChangeStock } from "../change-stock/use-case";
import { GetProductHistory } from "./query";

describe("GetProductHistory", () => {
  it("shows each change with type, quantity, before, after and time, newest first (spec: A product's history)", async () => {
    const { deps, clock, create } = inventoryWorld();
    const id = await create({}, "10");
    clock.advance(60_000);
    await new ChangeStock(deps).execute({ ownerId: OWNER, productId: id, kind: "set", quantity: "7", reason: "conteo" });

    const detail = await new GetProductHistory(deps).execute(id);

    expect(detail).toMatchObject({ stock: 7, statusLabel: "En stock" });
    expect(detail!.movements.map((m) => [m.type, m.delta, m.previousStock, m.newStock, m.reason, m.createdAt.toISOString()])).toEqual([
      ["ADJUSTMENT", -3, 10, 7, "conteo", "2026-12-13T15:01:01.000Z"],
      ["INITIAL", 10, 0, 10, null, "2026-12-13T15:00:01.000Z"],
    ]);
  });

  it("is null for a product that is not there", async () => {
    const { deps } = inventoryWorld();
    expect(await new GetProductHistory(deps).execute("00000000-0000-4000-8000-000000000000" as never)).toBeNull();
  });
});
