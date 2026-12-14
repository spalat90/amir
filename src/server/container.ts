import "server-only";
import { cache } from "react";
import { CurrentOwner } from "@/contexts/access/features/current-owner/query";
import { SignIn } from "@/contexts/access/features/sign-in/use-case";
import { SignOut } from "@/contexts/access/features/sign-out/use-case";
import { SupabaseAuth } from "@/contexts/access/infrastructure/supabase-auth";
import { ArchiveProduct } from "@/contexts/inventory/features/archive-product/use-case";
import { ChangeStock } from "@/contexts/inventory/features/change-stock/use-case";
import { CreateProduct } from "@/contexts/inventory/features/create-product/use-case";
import { EditProduct } from "@/contexts/inventory/features/edit-product/use-case";
import { ListProducts } from "@/contexts/inventory/features/list-products/query";
import { GetProductHistory } from "@/contexts/inventory/features/product-history/query";
import { RecentMovements } from "@/contexts/inventory/features/recent-movements/query";
import { inventoryRepositories } from "@/contexts/inventory/infrastructure/drizzle-repositories";
import type { ProductPictures, StockChanged } from "@/contexts/inventory/public-api";
import type { MercadoLibreApi, MercadoLibreAuth } from "@/contexts/marketplace/domain/ports";
import { ApplySale } from "@/contexts/marketplace/features/apply-sale/use-case";
import { CompleteConnection, StartConnection } from "@/contexts/marketplace/features/connect-account/use-case";
import { DisconnectAccount } from "@/contexts/marketplace/features/disconnect-account/use-case";
import { ImportListings } from "@/contexts/marketplace/features/import-listings/use-case";
import { GetIntegrationsPage } from "@/contexts/marketplace/features/integrations-page/query";
import { CreateProductFromListing, LinkListing, UnlinkListing } from "@/contexts/marketplace/features/link-listing/use-cases";
import { PollOrders } from "@/contexts/marketplace/features/poll-orders/use-case";
import { SyncListing } from "@/contexts/marketplace/features/sync-listing/use-case";
import { MercadoLibreHttpApi } from "@/contexts/marketplace/infrastructure/mercadolibre-http-api";
import { MercadoLibreOAuth, nodePkce } from "@/contexts/marketplace/infrastructure/mercadolibre-oauth";
import { marketplaceRepositories } from "@/contexts/marketplace/infrastructure/repositories";
import { StoredTokens } from "@/contexts/marketplace/infrastructure/stored-tokens";
import { TokenCipher } from "@/contexts/marketplace/infrastructure/token-cipher";
import { SystemClock } from "@/shared/kernel/clock";
import type { OwnerId } from "@/shared/kernel/owner";
import { DrizzleAccountDirectory } from "./account-directory";
import { getConfig, type MeliConfig } from "./config";
import { asOwner } from "./db";
import { fakeMercadoLibre } from "./fake-mercadolibre";
import { createSupabase } from "./supabase";
import { OwnerUnitOfWork } from "./unit-of-work";

/**
 * Composition root: the only place that builds adapters and hands them to use cases.
 * Each slice is wired here as `name: () => new UseCase({ ...ports })`, grouped by context.
 * Inventory and marketplace slices take the verified owner: their repositories exist only inside `asOwner`.
 */
export const clock = new SystemClock();

/** One auth adapter per request: React's cache() scopes it to the request being rendered. */
const auth = cache(() => new SupabaseAuth(createSupabase));

// --- Mercado Libre: off unless configured; a fake in memory with MELI_FAKE=1 (dev only).

const meliConfig = (): MeliConfig | null => getConfig().meli;
const requireMeli = (): MeliConfig => {
  const config = meliConfig();
  if (!config) throw new Error("Mercado Libre is not configured");
  return config;
};
const cipher = () => new TokenCipher(requireMeli().tokenKey);

const oauth = () => {
  const { clientId, clientSecret, redirectUri } = requireMeli();
  return new MercadoLibreOAuth({ fetch, clientId, clientSecret, redirectUri, clock });
};
const meliAuth = (): MercadoLibreAuth => (getConfig().meliFake ? fakeMercadoLibre() : oauth());

/** Mercado Libre for this owner's account; it refreshes the stored tokens as the owner. */
const meliApi = (owner: OwnerId): MercadoLibreApi => {
  if (getConfig().meliFake) return fakeMercadoLibre();
  const tokens = new StoredTokens({
    runAsOwner: (work) => asOwner(owner, work),
    cipher: cipher(),
    refresh: (refreshToken) => oauth().refresh(refreshToken),
    clock,
  });
  return new MercadoLibreHttpApi({ fetch, token: () => tokens.accessToken() });
};

/** The marketplace's repositories and the inventory gateway in one owner-scoped transaction. */
const marketplace = (owner: OwnerId) => ({
  unit: new OwnerUnitOfWork(owner, (tx) => marketplaceRepositories(tx, cipher(), inventoryRepositories)),
  clock,
  ownerId: owner,
});

const syncListing = (owner: OwnerId) => new SyncListing({ ...marketplace(owner), api: meliApi(owner) });
const applySale = (owner: OwnerId) => new ApplySale({ ...marketplace(owner), syncListing: (productId) => syncListing(owner).execute(productId) });

/** Inventory's ports filled by the marketplace: keep the listing in line, show its picture. */
const listingFollowsStock = (owner: OwnerId): StockChanged | undefined =>
  meliConfig() ? { afterCommit: async (productId) => void (await syncListing(owner).execute(productId)) } : undefined;
const listingPictures = (owner: OwnerId): ProductPictures | undefined =>
  meliConfig() ? { forProducts: (ids) => marketplace(owner).unit.run(({ listings }) => listings.pictures(ids)) } : undefined;

/** The inventory as this owner sees it: one RLS-bound transaction per unit of work. */
const inventory = (owner: OwnerId) => ({
  unit: new OwnerUnitOfWork(owner, inventoryRepositories),
  clock,
  stockChanged: listingFollowsStock(owner),
  pictures: listingPictures(owner),
});

export const container = {
  // access
  signIn: () => new SignIn(auth()),
  signOut: () => new SignOut(auth()),
  currentOwner: () => new CurrentOwner(auth()),
  // inventory
  createProduct: (owner: OwnerId) => new CreateProduct(inventory(owner)),
  editProduct: (owner: OwnerId) => new EditProduct(inventory(owner)),
  archiveProduct: (owner: OwnerId) => new ArchiveProduct(inventory(owner)),
  changeStock: (owner: OwnerId) => new ChangeStock(inventory(owner)),
  listProducts: (owner: OwnerId) => new ListProducts(inventory(owner)),
  productHistory: (owner: OwnerId) => new GetProductHistory(inventory(owner)),
  recentMovements: (owner: OwnerId) => new RecentMovements(inventory(owner)),
  // marketplace
  meliEnabled: () => meliConfig() !== null,
  meliFake: () => getConfig().meliFake,
  startConnection: () => new StartConnection({ auth: meliAuth(), pkce: nodePkce }),
  completeConnection: (owner: OwnerId) => new CompleteConnection({ ...marketplace(owner), auth: meliAuth() }),
  disconnectAccount: (owner: OwnerId) => new DisconnectAccount(marketplace(owner)),
  importListings: (owner: OwnerId) => new ImportListings({ ...marketplace(owner), api: meliApi(owner) }),
  linkListing: (owner: OwnerId) => new LinkListing(marketplace(owner)),
  unlinkListing: (owner: OwnerId) => new UnlinkListing(marketplace(owner)),
  createProductFromListing: (owner: OwnerId) => new CreateProductFromListing(marketplace(owner)),
  syncListing,
  applySale,
  pollOrders: (owner: OwnerId) => new PollOrders({ ...marketplace(owner), api: meliApi(owner), applySale: applySale(owner) }),
  integrationsPage: (owner: OwnerId) => new GetIntegrationsPage(marketplace(owner)),
  meliApi,
  /** The privileged seller → owner lookup, for the webhook and the poller (no session there). */
  accountDirectory: () => new DrizzleAccountDirectory(),
};
