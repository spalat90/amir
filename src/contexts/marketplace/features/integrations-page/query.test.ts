import { describe, expect, it } from "vitest";
import { remoteListing } from "../../domain/test-helpers";
import { marketplaceWorld } from "../../testing/world";
import { ImportListings } from "../import-listings/use-case";
import { GetIntegrationsPage } from "./query";

describe("GetIntegrationsPage", () => {
  it("shows the applied sale and the reactivation, newest first (spec: Reviewing what happened)", async () => {
    const { meli, clock, deps, applySale, linkedPerfume } = await marketplaceWorld();
    const { itemId } = await linkedPerfume("A", 4);
    clock.advance(60_000);
    await applySale.execute(meli.sell(itemId, "2001", clock.now()));

    const { events } = await new GetIntegrationsPage(deps).execute();

    expect(events.slice(0, 2).map((e) => [e.kind, e.orderId, e.itemId])).toEqual([
      ["listing_update", null, itemId],
      ["sale", "2001", itemId],
    ]);
  });

  it("explains listings, offers the unlinked products and suggests one by name", async () => {
    const { store, meli, deps } = await marketplaceWorld();
    meli.addListing(remoteListing({ itemId: "V", title: "Perfume Y Variantes", hasVariations: true }));
    meli.addListing(remoteListing({ itemId: "P", title: "Agua Z Eau De Toilette 100 Ml", status: "paused", subStatus: [] }));
    const agua = store.addProduct("Agua Z", 1, { sizeMl: 100, concentration: "edt" });
    await new ImportListings({ ...deps, api: meli }).execute();

    const page = await new GetIntegrationsPage(deps).execute();

    expect(Object.fromEntries(page.listings.map((l) => [l.itemId, l.note]))).toEqual({ V: "Con variantes, no soportada", P: "Pausada por vos" });
    expect(page.unlinkedProducts.map((p) => p.name)).toEqual(["Agua Z"]);
    expect(Object.fromEntries(page.listings.map((l) => [l.itemId, l.suggestion?.id ?? null]))).toEqual({ V: null, P: agua });
  });
});
