export type StockStatus = "out" | "low" | "ok";

/** Out at zero; low above zero and at or below the minimum; otherwise in stock. */
export function stockStatus(stock: number, minStock: number | null): StockStatus {
  if (stock === 0) return "out";
  if (minStock !== null && stock <= minStock) return "low";
  return "ok";
}
