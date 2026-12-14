import { describe, expect, it } from "vitest";
import { desiredListing } from "../domain/listing-state";
import { remoteListing } from "../domain/test-helpers";
import { FakeMercadoLibre } from "./fake-mercadolibre";

describe("FakeMercadoLibre", () => {
  it("records no write when the listing is already right", async () => {
    const meli = new FakeMercadoLibre().addListing(remoteListing({ itemId: "MLA1" }));
    const now = await meli.listing("MLA1");
    if (now.ok && desiredListing(3, now.value).action !== "none") await meli.setQuantity("MLA1", 1);
    expect(meli.writes).toEqual([]);
  });

  it("pauses a listing as out of stock when its last unit sells", async () => {
    const meli = new FakeMercadoLibre().addListing(remoteListing({ itemId: "MLA1" }));
    meli.sell("MLA1", "1", new Date());
    expect(meli.listingsById.get("MLA1")).toMatchObject({ status: "paused", subStatus: ["out_of_stock"], availableQuantity: 0 });
  });
});
