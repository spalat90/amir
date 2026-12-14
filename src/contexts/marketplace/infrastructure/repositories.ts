import "server-only";
import type { InventoryRepos } from "@/contexts/inventory/public-api";
import type { Db } from "@/server/db";
import type { MarketplaceRepos } from "../domain/ports";
import { DrizzleAccountRepository, DrizzleListingRepository, DrizzleOrderRepository, DrizzleSyncLog } from "./drizzle-repositories";
import { PublicApiInventoryGateway } from "./inventory-gateway";
import type { TokenCipher } from "./token-cipher";

/** The marketplace's repositories and the inventory gateway, all bound to one owner-scoped transaction. */
export function marketplaceRepositories(db: Db, cipher: TokenCipher, inventory: (db: Db) => InventoryRepos): MarketplaceRepos {
  return {
    accounts: new DrizzleAccountRepository(db, cipher),
    listings: new DrizzleListingRepository(db),
    orders: new DrizzleOrderRepository(db),
    log: new DrizzleSyncLog(db),
    inventory: new PublicApiInventoryGateway(inventory(db)),
  };
}
