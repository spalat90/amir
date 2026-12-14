import type { Id } from "@/shared/kernel/ids";

export type ListingId = Id<"Listing">;
/** A product id of the inventory context, carried as a plain value. */
export type LinkedProductId = string;

/** Mercado Libre's listing status and sub-status as it reports them. */
export interface ListingState {
  status: string;
  subStatus: string[];
  availableQuantity: number;
}

/** A listing as AMIR knows it: Mercado Libre's latest values plus the product it is linked to. */
export interface Listing extends ListingState {
  id: ListingId;
  /** Mercado Libre's item id: "MLA123456789". */
  itemId: string;
  title: string;
  /** From the SELLER_SKU attribute, else seller_custom_field; null when neither is set. */
  sku: string | null;
  permalink: string;
  pictureUrl: string | null;
  hasVariations: boolean;
  productId: LinkedProductId | null;
}

/** What the adapter reads of a listing on Mercado Libre. */
export type RemoteListing = Omit<Listing, "id" | "productId">;

/** A product as the name matcher needs it (from the inventory's public API). */
export interface ProductForMatch {
  id: LinkedProductId;
  name: string;
  brand: string | null;
  concentration: string | null;
  sizeMl: number | null;
  /** How the owner recognises it in a list: "Perfume Y de Marca X, EDP 50 ml". */
  label: string;
}
