import { describe, expect, it } from "vitest";
import { desiredListing } from "./listing-state";

const active = (qty = 1) => ({ status: "active", subStatus: [], availableQuantity: qty });
const outOfStock = { status: "paused", subStatus: ["out_of_stock"], availableQuantity: 0 };
const pausedBySeller = { status: "paused", subStatus: [], availableQuantity: 1 };

describe("desiredListing", () => {
  it("reactivates a sold-out listing while bottles remain (spec: Sold, bottles remain (reactivation))", () => {
    expect(desiredListing(3, outOfStock)).toEqual({ action: "activate" });
  });

  it("leaves it paused after the last bottle (spec: Sold, last bottle)", () => {
    expect(desiredListing(0, outOfStock)).toEqual({ action: "none", reason: "already-right" });
  });

  it("reactivates after a restock in AMIR (spec: Restocked in AMIR)", () => {
    expect(desiredListing(2, outOfStock)).toEqual({ action: "activate" });
  });

  it("pauses an active listing when stock reaches zero (spec: Sold in person)", () => {
    expect(desiredListing(0, active())).toEqual({ action: "pause" });
  });

  it("respects a listing the seller paused (spec: Paused by the seller)", () => {
    expect(desiredListing(5, pausedBySeller)).toEqual({ action: "none", reason: "paused-by-seller" });
    expect(desiredListing(0, pausedBySeller)).toEqual({ action: "none", reason: "paused-by-seller" });
  });

  it("does nothing when the listing is already right (spec: Listing already right)", () => {
    expect(desiredListing(4, active(1))).toEqual({ action: "none", reason: "already-right" });
  });

  it("brings an active listing with more units back to one", () => {
    expect(desiredListing(4, active(3))).toEqual({ action: "activate" });
  });

  it("does not touch closed or under-review listings", () => {
    expect(desiredListing(4, { status: "closed", subStatus: [], availableQuantity: 0 })).toEqual({ action: "none", reason: "not-updatable" });
    expect(desiredListing(4, { status: "under_review", subStatus: [], availableQuantity: 1 })).toEqual({ action: "none", reason: "not-updatable" });
  });
});
