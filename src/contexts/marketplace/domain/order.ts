/** A Mercado Libre order as the adapter reads it. */
export interface RemoteOrder {
  orderId: string;
  /** paid, confirmed, payment_required, payment_in_process, partially_paid, partially_refunded, pending_cancel, cancelled… */
  status: string;
  items: { itemId: string; variationId: string | null; quantity: number }[];
  /** When it was paid or closed, if Mercado Libre says. */
  closedAt: Date | null;
}

/** What AMIR has already done with an order. */
export type OrderRecord = "applied" | "flagged" | "unlinked" | "cancelled_after_sale";

export interface OrderLine {
  itemId: string;
  quantity: number;
  linked: boolean;
}

export type OrderDecision =
  | { decision: "apply"; lines: OrderLine[] }
  | { decision: "wait" }
  | { decision: "flag-cancelled" }
  | { decision: "ignore" };

/**
 * What to do with an order: a paid order is applied once, line by line (unlinked lines are only
 * recorded); an unpaid one waits; a cancellation of an order AMIR applied is flagged, never
 * restocked. Orders AMIR already handled are ignored.
 */
export function decideOrder(order: RemoteOrder, isLinked: (itemId: string) => boolean, already: OrderRecord | null): OrderDecision {
  if (order.status === "cancelled") return already === "applied" ? { decision: "flag-cancelled" } : { decision: "ignore" };
  if (already !== null) return { decision: "ignore" };
  if (order.status !== "paid") return { decision: "wait" };

  const quantities = new Map<string, number>();
  for (const item of order.items) quantities.set(item.itemId, (quantities.get(item.itemId) ?? 0) + item.quantity);
  if (quantities.size === 0) return { decision: "ignore" };
  return {
    decision: "apply",
    lines: [...quantities].map(([itemId, quantity]) => ({ itemId, quantity, linked: isLinked(itemId) })),
  };
}

export const saleReason = (orderId: string) => `Venta ML #${orderId}`;
