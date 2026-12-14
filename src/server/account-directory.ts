import "server-only";
import { eq } from "drizzle-orm";
import { meliAccounts } from "@/contexts/marketplace/infrastructure/schema";
import { ownerId, type OwnerId } from "@/shared/kernel/owner";
import { type Db, getDb } from "./db";

/**
 * The one privileged read the integration needs without a user session: which owner a Mercado
 * Libre seller belongs to (webhook) and which owners are connected (poller). It reads only these
 * columns of `meli_accounts`; everything after runs as that owner through `asOwner`.
 */
export class DrizzleAccountDirectory {
  constructor(private readonly db: Db = getDb()) {}

  async ownerOfSeller(sellerId: string): Promise<OwnerId | null> {
    const [row] = await this.db.select({ ownerId: meliAccounts.ownerId }).from(meliAccounts).where(eq(meliAccounts.sellerId, sellerId));
    return row ? ownerId(row.ownerId) : null;
  }

  async connectedOwners(): Promise<OwnerId[]> {
    const rows = await this.db.select({ ownerId: meliAccounts.ownerId }).from(meliAccounts).where(eq(meliAccounts.status, "connected"));
    return rows.map((r) => ownerId(r.ownerId));
  }
}
