import type { ListingState } from "./listing";

export type ListingAction =
  | { action: "none"; reason: "already-right" | "paused-by-seller" | "not-updatable" }
  | { action: "activate" }
  | { action: "pause" };

const isPausedBySeller = (l: ListingState) => l.status === "paused" && !l.subStatus.includes("out_of_stock");

/**
 * What a linked listing should become for the product's physical stock: one unit and active while
 * there is stock, paused (out of stock) at zero. A listing the seller paused by hand is left alone,
 * and closed or under-review listings cannot be updated.
 */
export function desiredListing(stock: number, listing: ListingState): ListingAction {
  if (listing.status !== "active" && listing.status !== "paused") return { action: "none", reason: "not-updatable" };
  if (isPausedBySeller(listing)) return { action: "none", reason: "paused-by-seller" };

  if (stock > 0) {
    if (listing.status === "active" && listing.availableQuantity === 1) return { action: "none", reason: "already-right" };
    return { action: "activate" };
  }
  if (listing.status === "paused") return { action: "none", reason: "already-right" };
  return { action: "pause" };
}

/** The quantity Mercado Libre is sent for an action. */
export const QUANTITY_FOR: Record<"activate" | "pause", number> = { activate: 1, pause: 0 };
