import "server-only";
import { and, desc, eq, inArray, isNotNull, ne, sql } from "drizzle-orm";
import type { Db } from "@/server/db";
import type { OwnerId } from "@/shared/kernel/owner";
import { err, ok, type Result } from "@/shared/kernel/result";
import type { Account, AccountId, TokenSet } from "../domain/account";
import type { LinkedProductId, Listing, ListingId, ListingState, RemoteListing } from "../domain/listing";
import type { OrderRecord } from "../domain/order";
import type { AccountRepository, ConnectError, ListingRepository, OrderEntry, OrderRepository, SyncLog } from "../domain/ports";
import type { SyncEvent, SyncEventKind } from "../domain/sync-event";
import { meliAccounts, meliListings, meliOrders, syncEvents } from "./schema";
import type { TokenCipher } from "./token-cipher";

const UNIQUE_VIOLATION = "23505";

function pgCode(error: unknown): string | undefined {
  for (let e: unknown = error; e && typeof e === "object"; e = (e as { cause?: unknown }).cause) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === "string") return code;
  }
  return undefined;
}

/** Runs a write in a savepoint; true when it hit a unique violation (the outer transaction stays usable). */
async function violatesUnique(db: Db, write: (tx: Db) => Promise<unknown>): Promise<boolean> {
  try {
    await db.transaction(async (tx) => {
      await write(tx);
    });
    return false;
  } catch (error) {
    if (pgCode(error) === UNIQUE_VIOLATION) return true;
    throw error;
  }
}

type AccountRow = typeof meliAccounts.$inferSelect;
const toAccount = (row: AccountRow): Account => ({
  id: row.id as AccountId,
  ownerId: row.ownerId as OwnerId,
  sellerId: row.sellerId,
  nickname: row.nickname,
  status: row.status as Account["status"],
  ordersCursor: row.ordersCursor,
  lastSyncAt: row.lastSyncAt,
});

export class DrizzleAccountRepository implements AccountRepository {
  constructor(
    private readonly db: Db,
    private readonly cipher: TokenCipher,
  ) {}

  async current(): Promise<Account | null> {
    const [row] = await this.db.select().from(meliAccounts).limit(1);
    return row ? toAccount(row) : null;
  }

  async connect(
    input: { ownerId: OwnerId; sellerId: string; nickname: string; tokens: TokenSet },
    now: Date,
  ): Promise<Result<Account, ConnectError>> {
    const current = await this.current();
    if (current && current.sellerId !== input.sellerId) return err({ kind: "other-account-connected", nickname: current.nickname });
    const values = {
      ownerId: input.ownerId,
      sellerId: input.sellerId,
      nickname: input.nickname,
      accessTokenEnc: this.cipher.encrypt(input.tokens.accessToken),
      refreshTokenEnc: this.cipher.encrypt(input.tokens.refreshToken),
      expiresAt: input.tokens.expiresAt,
      status: "connected",
      connectedAt: now,
      // Sales before connecting are already in the counted stock: start looking from now.
      ...(current ? {} : { ordersCursor: now }),
    };
    const taken = await violatesUnique(this.db, (tx) =>
      current
        ? tx.update(meliAccounts).set(values).where(eq(meliAccounts.id, current.id))
        : tx.insert(meliAccounts).values(values),
    );
    if (taken) return err({ kind: "seller-taken" });
    return ok((await this.current())!);
  }

  async markNeedsReauth(): Promise<void> {
    await this.db.update(meliAccounts).set({ status: "needs_reauth" });
  }

  async disconnect(): Promise<void> {
    await this.db.delete(meliAccounts);
  }

  async advanceCursor(cursor: Date, syncedAt: Date): Promise<void> {
    await this.db.update(meliAccounts).set({ ordersCursor: cursor, lastSyncAt: syncedAt });
  }
}

type ListingRow = typeof meliListings.$inferSelect;
const toListing = (row: ListingRow): Listing => ({
  id: row.id as ListingId,
  itemId: row.itemId,
  title: row.title,
  sku: row.sku,
  status: row.status,
  subStatus: row.subStatus,
  availableQuantity: row.availableQuantity,
  permalink: row.permalink,
  pictureUrl: row.pictureUrl,
  hasVariations: row.hasVariations,
  productId: row.productId,
});

export class DrizzleListingRepository implements ListingRepository {
  constructor(private readonly db: Db) {}

  async all(): Promise<Listing[]> {
    return (await this.db.select().from(meliListings).orderBy(meliListings.title)).map(toListing);
  }

  async byItem(itemId: string): Promise<Listing | null> {
    const [row] = await this.db.select().from(meliListings).where(eq(meliListings.itemId, itemId));
    return row ? toListing(row) : null;
  }

  async byProduct(productId: LinkedProductId): Promise<Listing | null> {
    const [row] = await this.db.select().from(meliListings).where(eq(meliListings.productId, productId));
    return row ? toListing(row) : null;
  }

  async upsert(listings: RemoteListing[], now: Date): Promise<void> {
    for (const l of listings) {
      const values = {
        itemId: l.itemId,
        title: l.title,
        sku: l.sku,
        status: l.status,
        subStatus: l.subStatus,
        availableQuantity: l.availableQuantity,
        permalink: l.permalink,
        pictureUrl: l.pictureUrl,
        hasVariations: l.hasVariations,
        importedAt: now,
      };
      const { itemId: _key, ...changes } = values;
      await this.db
        .insert(meliListings)
        .values(values)
        .onConflictDoUpdate({ target: [meliListings.ownerId, meliListings.itemId], set: changes });
    }
  }

  async updateState(itemId: string, state: ListingState, now: Date): Promise<void> {
    await this.db
      .update(meliListings)
      .set({ status: state.status, subStatus: state.subStatus, availableQuantity: state.availableQuantity, importedAt: now })
      .where(eq(meliListings.itemId, itemId));
  }

  async link(itemId: string, productId: LinkedProductId): Promise<Result<void, { kind: "already-linked" }>> {
    let changed = 0;
    const taken = await violatesUnique(this.db, async (tx) => {
      const rows = await tx
        .update(meliListings)
        .set({ productId })
        .where(and(eq(meliListings.itemId, itemId), sql`${meliListings.productId} is null`))
        .returning({ id: meliListings.id });
      changed = rows.length;
    });
    return taken || changed === 0 ? err({ kind: "already-linked" }) : ok(undefined);
  }

  async unlink(itemId: string): Promise<void> {
    await this.db.update(meliListings).set({ productId: null }).where(eq(meliListings.itemId, itemId));
  }

  async pictures(productIds: LinkedProductId[]): Promise<Map<LinkedProductId, string>> {
    if (productIds.length === 0) return new Map();
    const rows = await this.db
      .select({ productId: meliListings.productId, pictureUrl: meliListings.pictureUrl })
      .from(meliListings)
      .where(and(inArray(meliListings.productId, productIds), isNotNull(meliListings.pictureUrl)));
    return new Map(rows.map((r) => [r.productId!, r.pictureUrl!]));
  }
}

type OrderRow = typeof meliOrders.$inferSelect;
const toEntry = (row: OrderRow): OrderEntry => ({
  orderId: row.orderId,
  itemId: row.itemId,
  quantity: row.quantity,
  status: row.status as OrderRecord,
  flagReason: row.flagReason,
  productId: row.productId,
  paidAt: row.paidAt,
  createdAt: row.createdAt,
});

export class DrizzleOrderRepository implements OrderRepository {
  constructor(private readonly db: Db) {}

  async status(orderId: string): Promise<OrderRecord | null> {
    const rows = await this.db.select({ status: meliOrders.status }).from(meliOrders).where(eq(meliOrders.orderId, orderId));
    if (rows.length === 0) return null;
    // An order is "applied" when any of its lines changed stock.
    return (rows.find((r) => r.status === "applied") ?? rows[0]).status as OrderRecord;
  }

  async claim(entry: Omit<OrderEntry, "createdAt">, now: Date): Promise<boolean> {
    const rows = await this.db
      .insert(meliOrders)
      .values({ ...entry, createdAt: now })
      .onConflictDoNothing()
      .returning({ id: meliOrders.id });
    return rows.length === 1;
  }

  async setStatus(orderId: string, status: OrderRecord, flagReason: string | null): Promise<void> {
    await this.db.update(meliOrders).set({ status, flagReason }).where(eq(meliOrders.orderId, orderId));
  }

  async needingAttention(limit: number): Promise<OrderEntry[]> {
    const rows = await this.db.select().from(meliOrders).where(ne(meliOrders.status, "applied")).orderBy(desc(meliOrders.createdAt)).limit(limit);
    return rows.map(toEntry);
  }
}

export class DrizzleSyncLog implements SyncLog {
  constructor(private readonly db: Db) {}

  async add(event: SyncEvent): Promise<void> {
    await this.db.insert(syncEvents).values(event);
  }

  async recent(limit: number): Promise<SyncEvent[]> {
    const rows = await this.db.select().from(syncEvents).orderBy(desc(syncEvents.createdAt)).limit(limit);
    return rows.map((r) => ({ kind: r.kind as SyncEventKind, message: r.message, itemId: r.itemId, orderId: r.orderId, createdAt: r.createdAt }));
  }
}
