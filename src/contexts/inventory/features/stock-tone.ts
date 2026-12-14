import type { StockStatus } from "../domain/stock-status";

/** The badge and tally tone of a stock status. */
export const TONE: Record<StockStatus, "ok" | "low" | "out"> = { ok: "ok", low: "low", out: "out" };
