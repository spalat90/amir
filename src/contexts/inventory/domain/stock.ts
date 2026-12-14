import type { Id } from "@/shared/kernel/ids";
import type { OwnerId } from "@/shared/kernel/owner";
import { err, ok, type Result } from "@/shared/kernel/result";
import type { ProductId } from "./product";
import { MAX_UNITS } from "./quantity";

export type MovementId = Id<"Movement">;
export const MOVEMENT_TYPES = ["INITIAL", "IN", "OUT", "ADJUSTMENT"] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];

/** One recorded change of a product's physical stock. Permanent. */
export interface Movement {
  id: MovementId;
  productId: ProductId;
  /** Who made it. */
  userId: OwnerId;
  type: MovementType;
  /** Signed: +5 for an entry, −3 for an exit or a downward adjustment. */
  delta: number;
  previousStock: number;
  newStock: number;
  reason: string | null;
  createdAt: Date;
}

/** What the owner asks for: add units, remove units, or set the count. */
export type StockChange = { kind: "in"; quantity: number } | { kind: "out"; quantity: number } | { kind: "set"; quantity: number };

export type StockError =
  | { kind: "invalid-quantity" }
  | { kind: "insufficient"; available: number }
  | { kind: "archived" }
  | { kind: "unchanged" };

/** A product's stock as it stands, read under lock. */
export interface StockLevel {
  productId: ProductId;
  stock: number;
  archived: boolean;
}

export interface MovementContext {
  id: MovementId;
  userId: OwnerId;
  reason: string;
  now: Date;
}

export const MAX_REASON_LENGTH = 500;

const isUnits = (n: number) => Number.isSafeInteger(n) && n >= 0 && n <= MAX_UNITS;

/**
 * The movement a change produces, or why it is refused. Never below zero; nothing on an archived
 * product; entries and exits move at least one unit; setting the count it already has records nothing.
 */
export function applyStockChange(level: StockLevel, change: StockChange, context: MovementContext): Result<Movement, StockError> {
  if (level.archived) return err({ kind: "archived" });
  if (!isUnits(change.quantity)) return err({ kind: "invalid-quantity" });

  let type: MovementType;
  let newStock: number;
  switch (change.kind) {
    case "in":
      if (change.quantity === 0) return err({ kind: "invalid-quantity" });
      type = "IN";
      newStock = level.stock + change.quantity;
      if (newStock > MAX_UNITS) return err({ kind: "invalid-quantity" });
      break;
    case "out":
      if (change.quantity === 0) return err({ kind: "invalid-quantity" });
      if (change.quantity > level.stock) return err({ kind: "insufficient", available: level.stock });
      type = "OUT";
      newStock = level.stock - change.quantity;
      break;
    case "set":
      if (change.quantity === level.stock) return err({ kind: "unchanged" });
      type = "ADJUSTMENT";
      newStock = change.quantity;
      break;
  }

  return ok(movement(level, type, newStock, context));
}

/** The INITIAL movement of a product created with stock; none for zero. */
export function initialMovement(productId: ProductId, stock: number, context: MovementContext): Result<Movement | null, StockError> {
  if (!isUnits(stock)) return err({ kind: "invalid-quantity" });
  if (stock === 0) return ok(null);
  return ok(movement({ productId, stock: 0, archived: false }, "INITIAL", stock, context));
}

function movement(level: StockLevel, type: MovementType, newStock: number, context: MovementContext): Movement {
  const reason = context.reason.trim().slice(0, MAX_REASON_LENGTH);
  return {
    id: context.id,
    productId: level.productId,
    userId: context.userId,
    type,
    delta: newStock - level.stock,
    previousStock: level.stock,
    newStock,
    reason: reason || null,
    createdAt: context.now,
  };
}
