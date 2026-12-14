import type { Clock } from "@/shared/kernel/clock";
import { err, ok, type Result } from "@/shared/kernel/result";
import type { UnitOfWork } from "@/shared/kernel/unit-of-work";
import type { ProductNotFound } from "../../domain/errors";
import type { InventoryRepos } from "../../domain/ports";
import type { ProductId } from "../../domain/product";

export type ArchiveError = ProductNotFound | { kind: "already-archived" } | { kind: "not-archived" };

/** Archives a product (it keeps its stock and history) or restores it. Nothing is ever deleted. */
export class ArchiveProduct {
  constructor(private readonly deps: { unit: UnitOfWork<InventoryRepos>; clock: Clock }) {}

  execute(input: { productId: ProductId; archived: boolean }): Promise<Result<void, ArchiveError>> {
    return this.deps.unit.run(async ({ products }) => {
      const product = await products.find(input.productId);
      if (!product) return err({ kind: "not-found" });
      const now = this.deps.clock.now();
      const changed = input.archived ? product.archive(now) : product.unarchive(now);
      if (!changed.ok) return changed;
      await products.save(product);
      return ok(undefined);
    });
  }
}
