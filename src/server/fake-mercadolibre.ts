import "server-only";
import { remoteListing } from "@/contexts/marketplace/domain/test-helpers";
import { FakeMercadoLibre } from "@/contexts/marketplace/testing/fake-mercadolibre";

/**
 * Dev only (MELI_FAKE=1): one in-memory Mercado Libre for the whole process, with three listings,
 * so the integration can be tried before the real app is approved. Survives hot reloads.
 */
export function fakeMercadoLibre(): FakeMercadoLibre {
  const holder = globalThis as { __amirFakeMeli?: FakeMercadoLibre };
  if (!holder.__amirFakeMeli) {
    const meli = new FakeMercadoLibre();
    meli.callbackUrl = "/api/meli/callback";
    meli
      .addListing(
        remoteListing({
          itemId: "MLA1500000001",
          title: "Perfume Y Eau De Parfum 50 Ml",
          sku: null,
          pictureUrl: "/fake-meli/perfume-1.svg",
          permalink: "https://www.mercadolibre.com.ar/",
        }),
      )
      .addListing(
        remoteListing({
          itemId: "MLA1500000002",
          title: "Agua Z Eau De Toilette 100 Ml",
          sku: null,
          pictureUrl: "/fake-meli/perfume-2.svg",
          permalink: "https://www.mercadolibre.com.ar/",
        }),
      )
      .addListing(
        remoteListing({
          itemId: "MLA1500000003",
          title: "Perfume W Parfum 30 Ml",
          sku: null,
          pictureUrl: "/fake-meli/perfume-3.svg",
          permalink: "https://www.mercadolibre.com.ar/",
        }),
      );
    holder.__amirFakeMeli = meli;
  }
  return holder.__amirFakeMeli;
}
