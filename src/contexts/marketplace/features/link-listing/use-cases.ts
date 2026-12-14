import { err, ok, type Result } from "@/shared/kernel/result";
import type { LinkedProductId } from "../../domain/listing";
import { readPresentation } from "../../domain/name-match";
import type { MarketplaceDeps } from "../deps";

export type LinkError = { kind: "not-found" } | { kind: "variations" } | { kind: "already-linked" };

/** Links an unlinked listing to an unlinked product, by hand. */
export class LinkListing {
  constructor(private readonly deps: MarketplaceDeps) {}

  execute(input: { itemId: string; productId: LinkedProductId }): Promise<Result<void, LinkError>> {
    return this.deps.unit.run(async ({ listings, inventory, log }) => {
      const listing = await listings.byItem(input.itemId);
      if (!listing || (await inventory.stockOf(input.productId)) === null) return err({ kind: "not-found" });
      if (listing.hasVariations) return err({ kind: "variations" });
      const linked = await listings.link(input.itemId, input.productId);
      if (!linked.ok) return linked;
      await log.add({ kind: "import", message: `Vinculada a mano`, itemId: input.itemId, orderId: null, createdAt: this.deps.clock.now() });
      return ok(undefined);
    });
  }
}

/** Unlinks: the listing's sales stop touching the product and AMIR stops updating the listing. */
export class UnlinkListing {
  constructor(private readonly deps: MarketplaceDeps) {}

  execute(input: { itemId: string }): Promise<void> {
    return this.deps.unit.run(async ({ listings, log }) => {
      await listings.unlink(input.itemId);
      await log.add({ kind: "import", message: "Desvinculada", itemId: input.itemId, orderId: null, createdAt: this.deps.clock.now() });
    });
  }
}

export type CreateFromListingError = LinkError | { kind: "invalid"; message: string };

/** Creates the product a listing sells (its title, and the concentration and size the title states), with an initial stock, and links them. */
export class CreateProductFromListing {
  constructor(private readonly deps: MarketplaceDeps) {}

  execute(input: { itemId: string; initialStock: string }): Promise<Result<LinkedProductId, CreateFromListingError>> {
    return this.deps.unit.run(async ({ listings, inventory, log }) => {
      const listing = await listings.byItem(input.itemId);
      if (!listing) return err({ kind: "not-found" });
      if (listing.hasVariations) return err({ kind: "variations" });
      if (listing.productId) return err({ kind: "already-linked" });
      const now = this.deps.clock.now();
      const said = readPresentation(listing.title);
      const created = await inventory.createProduct({
        ownerId: this.deps.ownerId,
        name: listing.title,
        concentration: said.concentration ?? "",
        sizeMl: said.sizeMl === null ? "" : String(said.sizeMl),
        initialStock: input.initialStock,
        now,
      });
      if (!created.ok) return created;
      const linked = await listings.link(listing.itemId, created.value);
      if (!linked.ok) throw new Error("A just-created product cannot be linked already");
      await log.add({ kind: "import", message: "Perfume creado desde la publicación", itemId: listing.itemId, orderId: null, createdAt: now });
      return ok(created.value);
    });
  }
}
