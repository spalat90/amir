import type { OwnerId } from "@/shared/kernel/owner";
import { err, ok, type Result } from "@/shared/kernel/result";
import type { UnitOfWork } from "@/shared/kernel/unit-of-work";
import type { Account, AccountId, TokenSet } from "../domain/account";
import type { LinkedProductId, Listing, ListingId, ListingState, ProductForMatch, RemoteListing } from "../domain/listing";
import type { OrderRecord } from "../domain/order";
import type {
  AccountRepository,
  ConnectError,
  InventoryGateway,
  ListingRepository,
  MarketplaceRepos,
  OrderEntry,
  OrderRepository,
  SaleError,
  SyncLog,
} from "../domain/ports";
import type { SyncEvent } from "../domain/sync-event";

interface Product {
  id: LinkedProductId;
  name: string;
  sizeMl: number | null;
  concentration: string | null;
  stock: number;
  archived: boolean;
  movements: { delta: number; reason: string }[];
}

interface State {
  account: (Account & { tokens: TokenSet }) | null;
  listings: Map<string, Listing>;
  orders: Map<string, OrderEntry>;
  events: SyncEvent[];
  products: Map<LinkedProductId, Product>;
}

const clone = (s: State): State => ({
  account: s.account && { ...s.account, tokens: { ...s.account.tokens } },
  listings: new Map([...s.listings].map(([k, v]) => [k, { ...v, subStatus: [...v.subStatus] }])),
  orders: new Map([...s.orders].map(([k, v]) => [k, { ...v }])),
  events: s.events.map((e) => ({ ...e })),
  products: new Map([...s.products].map(([k, v]) => [k, { ...v, movements: [...v.movements] }])),
});

let seq = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;

/** One owner's marketplace data and a stand-in inventory, behind the same ports as the database. */
export class InMemoryMarketplace implements UnitOfWork<MarketplaceRepos> {
  state: State = { account: null, listings: new Map(), orders: new Map(), events: [], products: new Map() };
  /** Another owner already connected this seller id. */
  sellerTakenElsewhere = new Set<string>();

  readonly repos: MarketplaceRepos = {
    accounts: new Accounts(this),
    listings: new Listings(this),
    orders: new Orders(this),
    log: new Log(this),
    inventory: new Inventory(this),
  };

  async run<T>(work: (repos: MarketplaceRepos) => Promise<T>): Promise<T> {
    const before = clone(this.state);
    try {
      return await work(this.repos);
    } catch (error) {
      this.state = before;
      throw error;
    }
  }

  addProduct(name: string, stock: number, presentation: { sizeMl?: number | null; concentration?: string | null } = {}): LinkedProductId {
    const id = uuid();
    this.state.products.set(id, {
      id,
      name,
      sizeMl: presentation.sizeMl ?? null,
      concentration: presentation.concentration ?? null,
      stock,
      archived: false,
      movements: [],
    });
    return id;
  }

  product(id: LinkedProductId): Product {
    return this.state.products.get(id)!;
  }
}

class Accounts implements AccountRepository {
  constructor(private readonly db: InMemoryMarketplace) {}

  async current(): Promise<Account | null> {
    if (!this.db.state.account) return null;
    const { tokens: _t, ...account } = this.db.state.account;
    return { ...account };
  }

  async connect(input: { ownerId: OwnerId; sellerId: string; nickname: string; tokens: TokenSet }, now: Date): Promise<Result<Account, ConnectError>> {
    const current = this.db.state.account;
    if (current && current.sellerId !== input.sellerId) return err({ kind: "other-account-connected", nickname: current.nickname });
    if (this.db.sellerTakenElsewhere.has(input.sellerId)) return err({ kind: "seller-taken" });
    const account: Account = {
      id: current?.id ?? (uuid() as AccountId),
      ownerId: input.ownerId,
      sellerId: input.sellerId,
      nickname: input.nickname,
      status: "connected",
      ordersCursor: current?.ordersCursor ?? now,
      lastSyncAt: current?.lastSyncAt ?? null,
    };
    this.db.state.account = { ...account, tokens: { ...input.tokens } };
    return ok(account);
  }

  async markNeedsReauth(): Promise<void> {
    if (this.db.state.account) this.db.state.account.status = "needs_reauth";
  }

  async disconnect(): Promise<void> {
    this.db.state.account = null;
  }

  async advanceCursor(cursor: Date, syncedAt: Date): Promise<void> {
    if (this.db.state.account) Object.assign(this.db.state.account, { ordersCursor: cursor, lastSyncAt: syncedAt });
  }
}

class Listings implements ListingRepository {
  constructor(private readonly db: InMemoryMarketplace) {}

  async all(): Promise<Listing[]> {
    return [...this.db.state.listings.values()].map((l) => ({ ...l }));
  }

  async byItem(itemId: string): Promise<Listing | null> {
    const l = this.db.state.listings.get(itemId);
    return l ? { ...l } : null;
  }

  async byProduct(productId: LinkedProductId): Promise<Listing | null> {
    const l = [...this.db.state.listings.values()].find((x) => x.productId === productId);
    return l ? { ...l } : null;
  }

  async upsert(listings: RemoteListing[]): Promise<void> {
    for (const remote of listings) {
      const existing = this.db.state.listings.get(remote.itemId);
      this.db.state.listings.set(remote.itemId, {
        ...remote,
        id: existing?.id ?? (uuid() as ListingId),
        productId: existing?.productId ?? null,
      });
    }
  }

  async updateState(itemId: string, state: ListingState): Promise<void> {
    const l = this.db.state.listings.get(itemId);
    if (l) this.db.state.listings.set(itemId, { ...l, ...state });
  }

  async link(itemId: string, productId: LinkedProductId): Promise<Result<void, { kind: "already-linked" }>> {
    const taken = [...this.db.state.listings.values()].some((l) => l.productId === productId && l.itemId !== itemId);
    const l = this.db.state.listings.get(itemId);
    if (taken || !l || l.productId !== null) return err({ kind: "already-linked" });
    this.db.state.listings.set(itemId, { ...l, productId });
    return ok(undefined);
  }

  async unlink(itemId: string): Promise<void> {
    const l = this.db.state.listings.get(itemId);
    if (l) this.db.state.listings.set(itemId, { ...l, productId: null });
  }

  async pictures(productIds: LinkedProductId[]): Promise<Map<LinkedProductId, string>> {
    const wanted = new Set(productIds);
    return new Map(
      [...this.db.state.listings.values()]
        .filter((l) => l.productId !== null && wanted.has(l.productId) && l.pictureUrl)
        .map((l) => [l.productId!, l.pictureUrl!]),
    );
  }
}

class Orders implements OrderRepository {
  constructor(private readonly db: InMemoryMarketplace) {}

  async status(orderId: string): Promise<OrderRecord | null> {
    const lines = [...this.db.state.orders.values()].filter((o) => o.orderId === orderId);
    if (lines.length === 0) return null;
    return (lines.find((o) => o.status === "applied") ?? lines[0]).status;
  }

  async claim(entry: Omit<OrderEntry, "createdAt">, now: Date): Promise<boolean> {
    const key = `${entry.orderId}:${entry.itemId}`;
    if (this.db.state.orders.has(key)) return false;
    this.db.state.orders.set(key, { ...entry, createdAt: now });
    return true;
  }

  async setStatus(orderId: string, status: OrderRecord, flagReason: string | null): Promise<void> {
    for (const [key, o] of this.db.state.orders) if (o.orderId === orderId) this.db.state.orders.set(key, { ...o, status, flagReason });
  }

  async needingAttention(limit: number): Promise<OrderEntry[]> {
    return [...this.db.state.orders.values()]
      .filter((o) => o.status !== "applied")
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  }
}

class Log implements SyncLog {
  constructor(private readonly db: InMemoryMarketplace) {}

  async add(event: SyncEvent): Promise<void> {
    this.db.state.events.push({ ...event });
  }

  async recent(limit: number): Promise<SyncEvent[]> {
    return [...this.db.state.events].reverse().slice(0, limit);
  }
}

class Inventory implements InventoryGateway {
  constructor(private readonly db: InMemoryMarketplace) {}

  async productsForMatch(): Promise<ProductForMatch[]> {
    return [...this.db.state.products.values()]
      .filter((p) => !p.archived)
      .map(({ id, name, sizeMl, concentration }) => ({ id, name, brand: null, concentration, sizeMl, label: name }));
  }

  async stockOf(productId: LinkedProductId): Promise<number | null> {
    return this.db.state.products.get(productId)?.stock ?? null;
  }

  async recordSale(input: { productId: LinkedProductId; quantity: number; reason: string }): Promise<Result<{ newStock: number }, SaleError>> {
    const p = this.db.state.products.get(input.productId);
    if (!p) return err({ kind: "not-found" });
    if (p.archived) return err({ kind: "archived" });
    if (input.quantity > p.stock) return err({ kind: "insufficient", available: p.stock });
    p.stock -= input.quantity;
    p.movements.push({ delta: -input.quantity, reason: input.reason });
    return ok({ newStock: p.stock });
  }

  async createProduct(input: { name: string; concentration: string; sizeMl: string; initialStock: string }): Promise<Result<LinkedProductId, { kind: "invalid"; message: string }>> {
    if (!input.name.trim()) return err({ kind: "invalid", message: "name required" });
    const stock = input.initialStock.trim() ? Number.parseInt(input.initialStock, 10) : 0;
    return ok(
      this.db.addProduct(input.name.trim(), stock, {
        sizeMl: input.sizeMl ? Number.parseInt(input.sizeMl, 10) : null,
        concentration: input.concentration || null,
      }),
    );
  }
}
