import "server-only";
import {
  createProductFrom,
  findProductsForMatch,
  type InventoryRepos,
  type ProductId,
  recordExternalExit,
  stockOf,
} from "@/contexts/inventory/public-api";
import type { OwnerId } from "@/shared/kernel/owner";
import { err, ok, type Result } from "@/shared/kernel/result";
import type { LinkedProductId, ProductForMatch } from "../domain/listing";
import type { InventoryGateway, SaleError } from "../domain/ports";

/** The inventory, through its public API, bound to the same transaction as the marketplace's repositories. */
export class PublicApiInventoryGateway implements InventoryGateway {
  constructor(private readonly repos: InventoryRepos) {}

  productsForMatch(): Promise<ProductForMatch[]> {
    return findProductsForMatch(this.repos);
  }

  stockOf(productId: LinkedProductId): Promise<number | null> {
    return stockOf(this.repos, productId as ProductId);
  }

  async recordSale(input: { productId: LinkedProductId; quantity: number; reason: string; userId: OwnerId; now: Date }): Promise<Result<{ newStock: number }, SaleError>> {
    const result = await recordExternalExit(this.repos, { ...input, productId: input.productId as ProductId });
    return result.ok ? ok({ newStock: result.value.newStock }) : err(result.error);
  }

  async createProduct(input: {
    ownerId: OwnerId;
    name: string;
    concentration: string;
    sizeMl: string;
    initialStock: string;
    now: Date;
  }): Promise<Result<LinkedProductId, { kind: "invalid"; message: string }>> {
    const result = await createProductFrom(this.repos, input);
    if (result.ok) return ok(result.value);
    switch (result.error.kind) {
      case "sku-taken":
        return err({ kind: "invalid", message: "Ya existe un producto igual." });
      case "invalid-initial-stock":
        return err({ kind: "invalid", message: "El stock inicial tiene que ser un número entero de 0 o más." });
      case "invalid-product":
        return err({ kind: "invalid", message: result.error.problems.map((p) => `${p.field}: ${p.problem}`).join(", ") });
    }
  }
}
