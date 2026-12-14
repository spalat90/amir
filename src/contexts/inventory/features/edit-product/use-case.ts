import type { Clock } from "@/shared/kernel/clock";
import { err, ok, type Result } from "@/shared/kernel/result";
import type { UnitOfWork } from "@/shared/kernel/unit-of-work";
import type { ProductNotFound } from "../../domain/errors";
import type { InventoryRepos, SkuTaken } from "../../domain/ports";
import { type InvalidProduct, type ProductId, type ProductInput, parseProductInput } from "../../domain/product";

export type EditProductError = InvalidProduct | SkuTaken | ProductNotFound;

/** Changes a product's own fields under the creation rules. The stock is untouched. */
export class EditProduct {
  constructor(private readonly deps: { unit: UnitOfWork<InventoryRepos>; clock: Clock }) {}

  async execute(input: { productId: ProductId; fields: ProductInput }): Promise<Result<void, EditProductError>> {
    const fields = parseProductInput(input.fields);
    if (!fields.ok) return fields;
    return this.deps.unit.run(async ({ products }) => {
      const product = await products.find(input.productId);
      if (!product) return err({ kind: "not-found" });
      product.edit(fields.value, this.deps.clock.now());
      const saved = await products.save(product);
      return saved.ok ? ok(undefined) : saved;
    });
  }
}
