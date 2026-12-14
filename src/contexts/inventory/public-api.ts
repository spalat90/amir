// What other contexts may use of the inventory. The marketplace runs these inside its own unit of
// work, with repositories bound to the same owner-scoped transaction (see the composition root).
import { newId } from "@/shared/kernel/ids";
import type { OwnerId } from "@/shared/kernel/owner";
import { err, ok, type Result } from "@/shared/kernel/result";
import type { InventoryRepos } from "./domain/ports";
import type { ProductId } from "./domain/product";
import { applyStockChange, type Movement } from "./domain/stock";
import { type CreateProductError, createProductIn } from "./features/create-product/use-case";
import { presentation } from "./features/labels";

export type { InventoryRepos, ProductPictures, StockChanged } from "./domain/ports";
export type { ProductId } from "./domain/product";

/** The owner's active products, for matching listings by SKU. */
export interface ProductForMatch {
  id: ProductId;
  name: string;
  brand: string | null;
  concentration: string | null;
  sizeMl: number | null;
  /** "Perfume Y de Marca X, EDP 50 ml": how the owner recognises it in a list. */
  label: string;
}

/** The owner's active products, for suggesting a listing's product by name. */
export async function findProductsForMatch(repos: InventoryRepos): Promise<ProductForMatch[]> {
  const products = await repos.products.list({ search: "", archived: false });
  return products.map(({ id, name, brand, concentration, sizeMl }) => {
    const kind = presentation({ concentration, sizeMl });
    const label = [brand ? `${name} de ${brand}` : name, kind].filter(Boolean).join(", ");
    return { id, name, brand, concentration, sizeMl, label };
  });
}

export function stockOf(repos: InventoryRepos, productId: ProductId): Promise<number | null> {
  return repos.stock.current(productId);
}

export type ExternalExitError = { kind: "insufficient"; available: number } | { kind: "archived" } | { kind: "not-found" };

/**
 * Takes units off a product for a sale made elsewhere: an OUT movement with this reason, under the
 * stock row lock, never below zero and never on an archived product.
 */
export async function recordExternalExit(
  repos: InventoryRepos,
  input: { productId: ProductId; quantity: number; reason: string; userId: OwnerId; now: Date },
): Promise<Result<Movement, ExternalExitError>> {
  const level = await repos.stock.lock(input.productId);
  if (!level) return err({ kind: "not-found" });
  const movement = applyStockChange(level, { kind: "out", quantity: input.quantity }, {
    id: newId<"Movement">(),
    userId: input.userId,
    reason: input.reason,
    now: input.now,
  });
  if (!movement.ok) {
    if (movement.error.kind === "insufficient" || movement.error.kind === "archived") return err(movement.error);
    // A zero or invalid quantity cannot come from a paid order; treat it as nothing to take.
    return err({ kind: "insufficient", available: level.stock });
  }
  await repos.stock.set(input.productId, movement.value.newStock, input.now);
  await repos.movements.append(movement.value);
  return ok(movement.value);
}

/** Creates a product from another context's data (a listing's title, and what it says of concentration and size). */
export function createProductFrom(
  repos: InventoryRepos,
  input: { ownerId: OwnerId; name: string; concentration: string; sizeMl: string; initialStock: string; now: Date },
): Promise<Result<ProductId, CreateProductError>> {
  return createProductIn(
    repos,
    {
      ownerId: input.ownerId,
      fields: { name: input.name, brand: "", concentration: input.concentration, sizeMl: input.sizeMl, description: "", minStock: "" },
      initialStock: input.initialStock,
    },
    input.now,
  );
}
