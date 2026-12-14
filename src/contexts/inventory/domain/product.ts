import type { Id } from "@/shared/kernel/ids";
import type { OwnerId } from "@/shared/kernel/owner";
import { err, ok, type Result } from "@/shared/kernel/result";
import { parseUnits } from "./quantity";

export type ProductId = Id<"Product">;

/** A product id from a URL or a form: a uuid, or null for anything else (then it is simply not found). */
export function parseProductId(raw: string): ProductId | null {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw) ? (raw.toLowerCase() as ProductId) : null;
}

export const CONCENTRATIONS = ["edp", "edt", "parfum", "cologne", "other"] as const;
export type Concentration = (typeof CONCENTRATIONS)[number];

/** A product's own fields: one presentation of a perfume. */
export interface ProductFields {
  /** Optional and never asked for: the seller does not use SKUs. Unique per owner when stored. */
  sku: string | null;
  name: string;
  brand: string | null;
  concentration: Concentration | null;
  sizeMl: number | null;
  description: string | null;
  minStock: number | null;
}

/** The fields as a form sends them: text, blank meaning "not given". The SKU may be left out. */
export type ProductInput = Omit<Record<keyof ProductFields, string>, "sku"> & { sku?: string };

export type ProductField = keyof ProductFields;
export interface FieldProblem {
  field: ProductField;
  problem: "required" | "too-long" | "not-a-whole-number" | "not-positive" | "unknown-option";
}
export type InvalidProduct = { kind: "invalid-product"; problems: FieldProblem[] };

const LIMITS: Record<"sku" | "name" | "brand" | "description", number> = { sku: 64, name: 160, brand: 80, description: 2000 };

/** Validates every field at once, so a form can mark all the wrong ones. */
export function parseProductInput(input: ProductInput): Result<ProductFields, InvalidProduct> {
  const problems: FieldProblem[] = [];
  const text = (field: "sku" | "name" | "brand" | "description", required: boolean): string | null => {
    const value = (input[field] ?? "").trim();
    if (!value) {
      if (required) problems.push({ field, problem: "required" });
      return null;
    }
    if (value.length > LIMITS[field]) problems.push({ field, problem: "too-long" });
    return value;
  };

  const sku = text("sku", false);
  const name = text("name", true);
  const brand = text("brand", false);
  const description = text("description", false);

  let concentration: Concentration | null = null;
  const rawConcentration = input.concentration.trim().toLowerCase();
  if (rawConcentration) {
    if ((CONCENTRATIONS as readonly string[]).includes(rawConcentration)) concentration = rawConcentration as Concentration;
    else problems.push({ field: "concentration", problem: "unknown-option" });
  }

  let sizeMl: number | null = null;
  if (input.sizeMl.trim()) {
    sizeMl = parseUnits(input.sizeMl);
    if (sizeMl === null) problems.push({ field: "sizeMl", problem: "not-a-whole-number" });
    else if (sizeMl === 0) problems.push({ field: "sizeMl", problem: "not-positive" });
  }

  let minStock: number | null = null;
  if (input.minStock.trim()) {
    minStock = parseUnits(input.minStock);
    if (minStock === null) problems.push({ field: "minStock", problem: "not-a-whole-number" });
  }

  if (problems.length > 0) return err({ kind: "invalid-product", problems });
  return ok({ sku, name: name!, brand, concentration, sizeMl, description, minStock });
}

/** The key SKUs are unique by, per owner: no surrounding spaces, any letter case. */
export function skuKey(sku: string): string {
  return sku.trim().toLowerCase();
}

export interface ProductSnapshot extends ProductFields {
  id: ProductId;
  ownerId: OwnerId;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/** A perfume presentation the owner sells. Archived, never deleted. */
export class Product {
  private constructor(private state: ProductSnapshot) {}

  static create(id: ProductId, ownerId: OwnerId, fields: ProductFields, now: Date): Product {
    return new Product({ ...fields, id, ownerId, archivedAt: null, createdAt: now, updatedAt: now });
  }

  static restore(snapshot: ProductSnapshot): Product {
    return new Product({ ...snapshot });
  }

  get id(): ProductId {
    return this.state.id;
  }

  get isArchived(): boolean {
    return this.state.archivedAt !== null;
  }

  /** Changes the product's own fields; the stock is not one of them. */
  edit(fields: ProductFields, now: Date): void {
    this.state = { ...this.state, ...fields, updatedAt: now };
  }

  archive(now: Date): Result<void, { kind: "already-archived" }> {
    if (this.isArchived) return err({ kind: "already-archived" });
    this.state = { ...this.state, archivedAt: now, updatedAt: now };
    return ok(undefined);
  }

  unarchive(now: Date): Result<void, { kind: "not-archived" }> {
    if (!this.isArchived) return err({ kind: "not-archived" });
    this.state = { ...this.state, archivedAt: null, updatedAt: now };
    return ok(undefined);
  }

  snapshot(): ProductSnapshot {
    return { ...this.state };
  }
}
