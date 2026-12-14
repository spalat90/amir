import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { CreateProduct } from "@/contexts/inventory/features/create-product/use-case";
import { inventoryRepositories } from "@/contexts/inventory/infrastructure/drizzle-repositories";
import { remoteListing } from "@/contexts/marketplace/domain/test-helpers";
import { ApplySale } from "@/contexts/marketplace/features/apply-sale/use-case";
import { GetIntegrationsPage } from "@/contexts/marketplace/features/integrations-page/query";
import { ImportListings } from "@/contexts/marketplace/features/import-listings/use-case";
import { SyncListing } from "@/contexts/marketplace/features/sync-listing/use-case";
import { marketplaceRepositories } from "@/contexts/marketplace/infrastructure/repositories";
import { TokenCipher } from "@/contexts/marketplace/infrastructure/token-cipher";
import { FakeMercadoLibre } from "@/contexts/marketplace/testing/fake-mercadolibre";
import { closeDb } from "@/server/db";
import { OwnerUnitOfWork } from "@/server/unit-of-work";
import { FixedClock } from "@/shared/kernel/clock";
import { ownerId } from "@/shared/kernel/owner";
import { resetDatabase } from "./db";
import { asTestOwner, type TestOwner } from "./owners";

const clock = new FixedClock(new Date("2026-12-13T18:00:00Z"));
const cipher = new TokenCipher(Buffer.alloc(32, 6).toString("base64"));
const TOKENS = { accessToken: "APP_USR-secret-access", refreshToken: "TG-secret-refresh", expiresAt: new Date("2100-01-01T00:00:00Z") };

async function world(owner: TestOwner) {
  const id = ownerId(owner.id);
  const deps = { unit: new OwnerUnitOfWork(id, (tx) => marketplaceRepositories(tx, cipher, inventoryRepositories)), clock, ownerId: id };
  const meli = new FakeMercadoLibre();
  await deps.unit.run((r) => r.accounts.connect({ ownerId: id, sellerId: "123", nickname: "S", tokens: TOKENS }, clock.now()));
  const created = await new CreateProduct({ unit: new OwnerUnitOfWork(id, inventoryRepositories), clock }).execute({
    ownerId: id,
    fields: { name: "Perfume Y", brand: "", concentration: "edp", sizeMl: "50", description: "", minStock: "" },
    initialStock: "4",
  });
  if (!created.ok) throw new Error("no product");
  const listing = remoteListing({ itemId: "MLA1", title: "Perfume Y Eau De Parfum 50 Ml", sku: null });
  meli.addListing(listing);
  await new ImportListings({ ...deps, api: meli }).execute();
  await deps.unit.run((r) => r.listings.link("MLA1", created.value));
  const syncListing = new SyncListing({ ...deps, api: meli });
  const applySale = new ApplySale({ ...deps, syncListing: (p) => syncListing.execute(p) });
  return { deps, meli, productId: created.value, applySale };
}

beforeEach(resetDatabase);
afterAll(closeDb);

describe("ApplySale against PostgreSQL", () => {
  it("applies one order seen twice at the same time once (spec: Same order seen twice)", async () => {
    const owner = await asTestOwner();
    const { meli, productId, applySale } = await world(owner);
    const order = meli.sell("MLA1", "2001", clock.now());

    const outcomes = await Promise.all([applySale.execute(order), applySale.execute(order), applySale.execute(order)]);

    expect(outcomes.reduce((n, o) => n + o.applied, 0)).toBe(1);
    const stock = await owner.run((tx) => inventoryRepositories(tx).stock.current(productId));
    const movements = await owner.run((tx) => inventoryRepositories(tx).movements.forProduct(productId, 10));
    expect(stock).toBe(3);
    expect(movements.filter((m) => m.reason === "Venta ML #2001")).toHaveLength(1);
    expect(meli.listingsById.get("MLA1")).toMatchObject({ status: "active", availableQuantity: 1 });
  });

  it("shows no token in what the integrations page reads (spec: Tokens never reach the browser)", async () => {
    const owner = await asTestOwner();
    const { deps } = await world(owner);
    const page = JSON.stringify(await new GetIntegrationsPage(deps).execute());
    expect(page).not.toContain(TOKENS.accessToken);
    expect(page).not.toContain(TOKENS.refreshToken);
    expect(page).toContain('"nickname":"S"');
  });
});
