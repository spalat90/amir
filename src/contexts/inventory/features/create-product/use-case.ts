import type { Clock } from "@/shared/kernel/clock";
import { newId } from "@/shared/kernel/ids";
import type { OwnerId } from "@/shared/kernel/owner";
import { err, ok, type Result } from "@/shared/kernel/result";
import type { UnitOfWork } from "@/shared/kernel/unit-of-work";
import type { InventoryRepos, SkuTaken, StockChanged } from "../../domain/ports";
import { type InvalidProduct, Product, type ProductId, type ProductInput, parseProductInput } from "../../domain/product";
import { parseUnits } from "../../domain/quantity";
import { initialMovement } from "../../domain/stock";
import { notify } from "../change-stock/use-case";

export interface CreateProductInput {
  ownerId: OwnerId;
  fields: ProductInput;
  /** Blank means 0. */
  initialStock: string;
}

export type CreateProductError = InvalidProduct | SkuTaken | { kind: "invalid-initial-stock" };

/** Creates a product with its inventory record, and an INITIAL movement when it starts with stock. */
export class CreateProduct {
  constructor(private readonly deps: { unit: UnitOfWork<InventoryRepos>; clock: Clock; stockChanged?: StockChanged }) {}

  async execute(input: CreateProductInput): Promise<Result<ProductId, CreateProductError>> {
    const now = this.deps.clock.now();
    const result = await this.deps.unit.run((repos) => createProductIn(repos, input, now));
    if (result.ok) await notify(this.deps.stockChanged, result.value, (await this.stockOf(result.value)) ?? 0);
    return result;
  }

  private stockOf(id: ProductId): Promise<number | null> {
    return this.deps.unit.run(({ stock }) => stock.current(id));
  }
}

/** The creation itself, inside a unit of work someone else holds (the marketplace creates products from listings). */
export async function createProductIn(repos: InventoryRepos, input: CreateProductInput, now: Date): Promise<Result<ProductId, CreateProductError>> {
  const fields = parseProductInput(input.fields);
  if (!fields.ok) return fields;
  const stock = input.initialStock.trim() ? parseUnits(input.initialStock) : 0;
  if (stock === null) return err({ kind: "invalid-initial-stock" });

  const id = newId<"Product">();
  const movement = initialMovement(id, stock, { id: newId<"Movement">(), userId: input.ownerId, reason: "", now });
  if (!movement.ok) return err({ kind: "invalid-initial-stock" });

  const added = await repos.products.add(Product.create(id, input.ownerId, fields.value, now));
  if (!added.ok) return added;
  await repos.stock.open(id, stock, now);
  if (movement.value) await repos.movements.append(movement.value);
  return ok(id);
}
