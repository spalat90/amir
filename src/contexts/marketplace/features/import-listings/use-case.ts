import { ok, type Result } from "@/shared/kernel/result";
import type { MeliError, MercadoLibreApi } from "../../domain/ports";
import { type MarketplaceDeps, recordFailure } from "../deps";

/** Reads the seller's listings, keeps their latest values and links new ones by SKU. */
export class ImportListings {
  constructor(private readonly deps: MarketplaceDeps & { api: MercadoLibreApi }) {}

  /** Imports only: linking is the owner's call, helped by the suggestions on the integrations page. */
  async execute(): Promise<Result<{ imported: number }, MeliError>> {
    const remote = await this.deps.api.listings();
    if (!remote.ok) {
      await recordFailure(this.deps, remote.error, { what: "Importar publicaciones" });
      return remote;
    }
    const now = this.deps.clock.now();
    return this.deps.unit.run(async ({ listings, log }) => {
      await listings.upsert(remote.value, now);
      await log.add({
        kind: "import",
        message: `${remote.value.length} publicaciones importadas`,
        itemId: null,
        orderId: null,
        createdAt: now,
      });
      return ok({ imported: remote.value.length });
    });
  }
}
