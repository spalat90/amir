import type { Clock } from "@/shared/kernel/clock";
import { newId } from "@/shared/kernel/ids";
import type { OwnerId } from "@/shared/kernel/owner";
import { err, ok, type Result } from "@/shared/kernel/result";
import type { UnitOfWork } from "@/shared/kernel/unit-of-work";
import type { ProductNotFound } from "../../domain/errors";
import { IGNORE_STOCK_CHANGES, type InventoryRepos, type StockChanged } from "../../domain/ports";
import type { ProductId } from "../../domain/product";
import { parseUnits } from "../../domain/quantity";
import { applyStockChange, type Movement, type StockChange, type StockError } from "../../domain/stock";

export interface ChangeStockInput {
  ownerId: OwnerId;
  productId: ProductId;
  kind: StockChange["kind"];
  /** As typed: a whole number of units. */
  quantity: string;
  reason: string;
}

export type ChangeStockError = StockError | ProductNotFound;

/**
 * Adds, removes or sets a product's stock. Under one transaction it locks the stock row, lets the
 * domain compute the movement, then writes the new stock and the movement together.
 */
export class ChangeStock {
  constructor(private readonly deps: { unit: UnitOfWork<InventoryRepos>; clock: Clock; stockChanged?: StockChanged }) {}

  async execute(input: ChangeStockInput): Promise<Result<Movement, ChangeStockError>> {
    const quantity = parseUnits(input.quantity);
    if (quantity === null) return err({ kind: "invalid-quantity" });

    const result = await this.deps.unit.run(async ({ stock, movements }): Promise<Result<Movement, ChangeStockError>> => {
      const level = await stock.lock(input.productId);
      if (!level) return err({ kind: "not-found" });
      const now = this.deps.clock.now();
      const movement = applyStockChange(level, { kind: input.kind, quantity }, {
        id: newId<"Movement">(),
        userId: input.ownerId,
        reason: input.reason,
        now,
      });
      if (!movement.ok) return movement;
      await stock.set(input.productId, movement.value.newStock, now);
      await movements.append(movement.value);
      return ok(movement.value);
    });
    if (result.ok) await notify(this.deps.stockChanged, input.productId, result.value.newStock);
    return result;
  }
}

/** Tells the listener after the commit. Its failure never undoes or fails the committed change. */
export async function notify(listener: StockChanged = IGNORE_STOCK_CHANGES, productId: ProductId, newStock: number): Promise<void> {
  try {
    await listener.afterCommit(productId, newStock);
  } catch {
    // The listener records its own failures (the marketplace's sync log); the stock change stands.
  }
}
