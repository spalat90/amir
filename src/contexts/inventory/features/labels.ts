import type { Concentration } from "../domain/product";
import type { MovementType } from "../domain/stock";
import type { StockStatus } from "../domain/stock-status";

/** Spanish copy for the inventory's enumerations, shared by its slices. */
export const STATUS_LABEL: Record<StockStatus, string> = { out: "Sin stock", low: "Stock bajo", ok: "En stock" };

export const CONCENTRATION_LABEL: Record<Concentration, string> = {
  edp: "EDP",
  edt: "EDT",
  parfum: "Parfum",
  cologne: "Colonia",
  other: "Otra",
};

export const MOVEMENT_LABEL: Record<MovementType, string> = {
  INITIAL: "Inicial",
  IN: "Entrada",
  OUT: "Salida",
  ADJUSTMENT: "Ajuste",
};

/** The presentation of a perfume: "EDP 50 ml", or null when neither is known. */
export function presentation(p: { concentration: Concentration | null; sizeMl: number | null }): string | null {
  return [p.concentration && CONCENTRATION_LABEL[p.concentration], p.sizeMl && `${p.sizeMl} ml`].filter(Boolean).join(" ") || null;
}
