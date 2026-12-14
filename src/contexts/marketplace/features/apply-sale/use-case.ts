import type { LinkedProductId } from "../../domain/listing";
import { decideOrder, type RemoteOrder, saleReason } from "../../domain/order";
import type { MarketplaceDeps } from "../deps";

export interface SaleOutcome {
  applied: number;
  flagged: number;
}

const FLAG: Record<"insufficient" | "archived" | "not-found", string> = {
  insufficient: "Vendido sin stock en AMIR",
  archived: "Vendido, pero el producto está archivado",
  "not-found": "Vendido, pero el producto vinculado ya no existe",
};

/**
 * Applies a Mercado Libre order once: each line of a linked listing takes its units off the product
 * (an OUT "Venta ML #…"), in the same transaction that records the order line, whose unique key makes
 * repeats harmless. Then, after the commit, each touched listing is brought in line with the stock.
 */
export class ApplySale {
  constructor(private readonly deps: MarketplaceDeps & { syncListing: (productId: LinkedProductId) => Promise<unknown> }) {}

  async execute(order: RemoteOrder): Promise<SaleOutcome> {
    const now = this.deps.clock.now();
    const { touched, outcome } = await this.deps.unit.run(async ({ listings, orders, inventory, log }) => {
      const outcome: SaleOutcome = { applied: 0, flagged: 0 };
      const touched: LinkedProductId[] = [];
      const linkedProduct = new Map<string, LinkedProductId>();
      for (const item of order.items) {
        const listing = await listings.byItem(item.itemId);
        if (listing?.productId) linkedProduct.set(item.itemId, listing.productId);
      }

      const decision = decideOrder(order, (itemId) => linkedProduct.has(itemId), await orders.status(order.orderId));
      if (decision.decision === "flag-cancelled") {
        await orders.setStatus(order.orderId, "cancelled_after_sale", "Venta cancelada: revisá si volvió el perfume");
        await log.add({ kind: "warning", message: "Venta cancelada: revisá si volvió el perfume", itemId: order.items[0]?.itemId ?? null, orderId: order.orderId, createdAt: now });
        outcome.flagged++;
      }
      if (decision.decision !== "apply") return { touched, outcome };

      for (const line of decision.lines) {
        const productId = linkedProduct.get(line.itemId) ?? null;
        const base = { orderId: order.orderId, itemId: line.itemId, quantity: line.quantity, productId, paidAt: order.closedAt };
        if (!productId) {
          if (await orders.claim({ ...base, status: "unlinked", flagReason: "Venta de una publicación sin producto vinculado" }, now)) {
            await log.add({ kind: "warning", message: "Venta de una publicación sin producto vinculado", itemId: line.itemId, orderId: order.orderId, createdAt: now });
            outcome.flagged++;
          }
          continue;
        }
        // Claim first: a concurrent attempt at the same order line waits on the unique key, then skips.
        if (!(await orders.claim({ ...base, status: "applied", flagReason: null }, now))) continue;
        const sale = await inventory.recordSale({ productId, quantity: line.quantity, reason: saleReason(order.orderId), userId: this.deps.ownerId, now });
        touched.push(productId);
        if (sale.ok) {
          await log.add({ kind: "sale", message: `Venta: −${line.quantity}, quedan ${sale.value.newStock}`, itemId: line.itemId, orderId: order.orderId, createdAt: now });
          outcome.applied++;
        } else {
          await orders.setStatus(order.orderId, "flagged", FLAG[sale.error.kind]);
          await log.add({ kind: "warning", message: FLAG[sale.error.kind], itemId: line.itemId, orderId: order.orderId, createdAt: now });
          outcome.flagged++;
        }
      }
      return { touched, outcome };
    });

    for (const productId of touched) await this.deps.syncListing(productId);
    return outcome;
  }
}
