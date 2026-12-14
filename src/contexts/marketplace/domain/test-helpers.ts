import type { Listing, ListingId, RemoteListing } from "./listing";
import type { RemoteOrder } from "./order";

let n = 0;
export const remoteListing = (overrides: Partial<RemoteListing> = {}): RemoteListing => ({
  itemId: `MLA${100000 + ++n}`,
  title: "Perfume Y EDP 50 ml",
  sku: "XY-EDP-50",
  status: "active",
  subStatus: [],
  availableQuantity: 1,
  permalink: "https://articulo.mercadolibre.com.ar/MLA-1",
  pictureUrl: "https://http2.mlstatic.com/D_NQ_NP_1-F.jpg",
  hasVariations: false,
  ...overrides,
});

export const listing = (overrides: Partial<Listing> = {}): Listing => ({
  ...remoteListing(),
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}` as ListingId,
  productId: null,
  ...overrides,
});

export const order = (overrides: Partial<RemoteOrder> = {}): RemoteOrder => ({
  orderId: "2000001",
  status: "paid",
  items: [{ itemId: "MLA1", variationId: null, quantity: 1 }],
  closedAt: new Date("2026-12-13T15:00:00Z"),
  ...overrides,
});
