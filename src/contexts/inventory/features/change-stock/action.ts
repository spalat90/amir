"use server";

import { refresh } from "next/cache";
import { container } from "@/server/container";
import { requireOwner } from "@/server/session";
import { formatDelta, formatUnits } from "@/shared/ui/format";
import { parseProductId } from "../../domain/product";
import type { StockChange } from "../../domain/stock";
import type { ChangeStockError } from "./use-case";

export interface ChangeStockState {
  kind: StockChange["kind"];
  quantity: string;
  reason: string;
  error?: string;
  done?: string;
}

function describe(error: ChangeStockError): string {
  switch (error.kind) {
    case "invalid-quantity":
      return "La cantidad tiene que ser un número entero: mayor que cero para sumar o restar, 0 o más para fijar.";
    case "insufficient":
      return `No alcanza: solo hay ${formatUnits(error.available)}.`;
    case "archived":
      return "El producto está archivado. Restauralo para mover su stock.";
    case "unchanged":
      return "El stock ya es ese; no se registró nada.";
    case "not-found":
      return "Ese producto no existe.";
  }
}

const KINDS = ["in", "out", "set"] as const;

export async function changeStock(productId: string, previous: ChangeStockState, formData: FormData): Promise<ChangeStockState> {
  const owner = await requireOwner();
  const rawKind = String(formData.get("kind") ?? "");
  const kind = (KINDS as readonly string[]).includes(rawKind) ? (rawKind as StockChange["kind"]) : previous.kind;
  const quantity = String(formData.get("quantity") ?? "");
  const reason = String(formData.get("reason") ?? "");

  const id = parseProductId(productId);
  if (!id) return { kind, quantity, reason, error: describe({ kind: "not-found" }) };
  const result = await container.changeStock(owner.id).execute({ ownerId: owner.id, productId: id, kind, quantity, reason });
  if (!result.ok) return { kind, quantity, reason, error: describe(result.error) };

  refresh();
  const m = result.value;
  return { kind, quantity: "", reason: "", done: `Listo: ${formatDelta(m.delta)} (de ${formatUnits(m.previousStock)} a ${formatUnits(m.newStock)}).` };
}
