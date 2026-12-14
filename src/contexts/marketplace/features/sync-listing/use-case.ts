import { ok, type Result } from "@/shared/kernel/result";
import type { LinkedProductId } from "../../domain/listing";
import { desiredListing, QUANTITY_FOR } from "../../domain/listing-state";
import type { MeliError, MercadoLibreApi } from "../../domain/ports";
import { type MarketplaceDeps, recordFailure } from "../deps";

export type SyncOutcome = "none" | "activated" | "paused" | "not-linked";

/**
 * Brings a product's listing in line with its physical stock: one unit and active while there is
 * stock, paused at zero, nothing when it is already right or was paused by the seller.
 * Only the available quantity is ever written.
 */
export class SyncListing {
  constructor(private readonly deps: MarketplaceDeps & { api: MercadoLibreApi }) {}

  async execute(productId: LinkedProductId): Promise<Result<SyncOutcome, MeliError>> {
    const known = await this.deps.unit.run(async ({ accounts, listings, inventory }) => {
      const account = await accounts.current();
      if (account?.status !== "connected") return null;
      const listing = await listings.byProduct(productId);
      const stock = await inventory.stockOf(productId);
      return listing && stock !== null ? { listing, stock } : null;
    });
    if (!known) return ok("not-linked");
    const { listing, stock } = known;

    const fresh = await this.deps.api.listing(listing.itemId);
    if (!fresh.ok) {
      await recordFailure(this.deps, fresh.error, { what: "Leer la publicación", itemId: listing.itemId });
      return fresh;
    }
    const decision = desiredListing(stock, fresh.value);
    if (decision.action === "none") {
      await this.deps.unit.run(({ listings }) => listings.updateState(listing.itemId, fresh.value, this.deps.clock.now()));
      return ok("none");
    }

    const written = await this.deps.api.setQuantity(listing.itemId, QUANTITY_FOR[decision.action]);
    if (!written.ok) {
      await recordFailure(this.deps, written.error, {
        what: decision.action === "activate" ? "Reactivar la publicación" : "Pausar la publicación",
        itemId: listing.itemId,
      });
      return written;
    }

    const now = this.deps.clock.now();
    await this.deps.unit.run(async ({ listings, log }) => {
      const state =
        decision.action === "activate"
          ? { status: "active", subStatus: [], availableQuantity: 1 }
          : { status: "paused", subStatus: ["out_of_stock"], availableQuantity: 0 };
      await listings.updateState(listing.itemId, state, now);
      await log.add({
        kind: "listing_update",
        message: decision.action === "activate" ? `Publicación activa con 1 unidad (quedan ${stock})` : "Publicación pausada: sin stock en AMIR",
        itemId: listing.itemId,
        orderId: null,
        createdAt: now,
      });
    });
    return ok(decision.action === "activate" ? "activated" : "paused");
  }
}
