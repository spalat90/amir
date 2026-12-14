import { err, ok, type Result } from "@/shared/kernel/result";
import type { MeliError, MercadoLibreApi } from "../../domain/ports";
import type { ApplySale, SaleOutcome } from "../apply-sale/use-case";
import { type MarketplaceDeps, recordFailure } from "../deps";

/** Mercado Libre filters orders by the hour; look back this much more and let idempotency absorb repeats. */
const OVERLAP_MS = 60 * 60_000;

/** Looks for orders updated since the last look and applies them. */
export class PollOrders {
  constructor(private readonly deps: MarketplaceDeps & { api: MercadoLibreApi; applySale: ApplySale }) {}

  async execute(): Promise<Result<SaleOutcome & { seen: number }, MeliError | { kind: "not-connected" }>> {
    const account = await this.deps.unit.run(({ accounts }) => accounts.current());
    if (!account || account.status !== "connected") return err({ kind: "not-connected" });

    const startedAt = this.deps.clock.now();
    const since = new Date((account.ordersCursor ?? startedAt).getTime() - OVERLAP_MS);
    const orders = await this.deps.api.ordersUpdatedSince(since);
    if (!orders.ok) {
      await recordFailure(this.deps, orders.error, { what: "Buscar ventas" });
      return orders;
    }

    const total: SaleOutcome & { seen: number } = { applied: 0, flagged: 0, seen: orders.value.length };
    for (const order of orders.value) {
      const outcome = await this.deps.applySale.execute(order);
      total.applied += outcome.applied;
      total.flagged += outcome.flagged;
    }
    await this.deps.unit.run(({ accounts }) => accounts.advanceCursor(startedAt, this.deps.clock.now()));
    return ok(total);
  }
}
