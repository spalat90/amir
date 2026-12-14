import type { Account } from "../../domain/account";
import type { Listing, ProductForMatch } from "../../domain/listing";
import { suggestByName } from "../../domain/name-match";
import type { OrderEntry } from "../../domain/ports";
import type { SyncEvent } from "../../domain/sync-event";
import type { MarketplaceDeps } from "../deps";

export interface ListingRow extends Listing {
  productName: string | null;
  /** The unlinked product whose name fits the title best, to confirm with one click. */
  suggestion: ProductForMatch | null;
  /** Why it is not linked, or what state it is in, in Spanish. */
  note: string | null;
}

export interface IntegrationsPage {
  account: Account | null;
  listings: ListingRow[];
  unlinkedProducts: ProductForMatch[];
  attention: OrderEntry[];
  events: SyncEvent[];
}

const noteFor = (l: Listing): string | null => {
  if (l.hasVariations) return "Con variantes, no soportada";
  if (l.status === "paused" && !l.subStatus.includes("out_of_stock")) return "Pausada por vos";
  if (l.status === "paused") return "Pausada: sin stock";
  if (l.status !== "active") return `Estado en Mercado Libre: ${l.status}`;
  return null;
};

/** Everything /integraciones shows, read in one go. */
export class GetIntegrationsPage {
  constructor(private readonly deps: MarketplaceDeps) {}

  execute(): Promise<IntegrationsPage> {
    return this.deps.unit.run(async ({ accounts, listings, orders, log, inventory }) => {
      // One after another: they share one transaction, and so one connection.
      const account = await accounts.current();
      const all = await listings.all();
      const products = await inventory.productsForMatch();
      const attention = await orders.needingAttention(50);
      const events = await log.recent(50);
      const names = new Map(products.map((p) => [p.id, p.label]));
      const linked = new Set(all.map((l) => l.productId).filter(Boolean));
      const suggestions = suggestByName(all, products);
      return {
        account,
        listings: all.map((l) => ({
          ...l,
          productName: l.productId ? (names.get(l.productId) ?? "Perfume archivado") : null,
          suggestion: suggestions.get(l.itemId) ?? null,
          note: noteFor(l),
        })),
        unlinkedProducts: products.filter((p) => !linked.has(p.id)),
        attention,
        events,
      };
    });
  }
}
