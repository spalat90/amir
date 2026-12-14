import { FixedClock } from "@/shared/kernel/clock";
import { OWNER, input } from "../domain/test-helpers";
import type { ProductId, ProductInput } from "../domain/product";
import { CreateProduct } from "../features/create-product/use-case";
import { InMemoryInventory } from "./in-memory";

/** An in-memory inventory, a clock that moves one second per product, and a way to add products. */
export function inventoryWorld() {
  const inventory = new InMemoryInventory();
  const clock = new FixedClock(new Date("2026-12-13T15:00:00Z"));
  const deps = { unit: inventory, clock };
  const create = async (overrides: Partial<ProductInput> = {}, initialStock = ""): Promise<ProductId> => {
    clock.advance(1000);
    const result = await new CreateProduct(deps).execute({ ownerId: OWNER, fields: input(overrides), initialStock });
    if (!result.ok) throw new Error(`could not create: ${JSON.stringify(result.error)}`);
    return result.value;
  };
  return { inventory, clock, deps, create };
}
