import type { OwnerId } from "@/shared/kernel/owner";
import type { Result } from "@/shared/kernel/result";
import type { Account, TokenSet } from "./account";
import type { LinkedProductId, Listing, ListingState, ProductForMatch, RemoteListing } from "./listing";
import type { OrderRecord, RemoteOrder } from "./order";
import type { SyncEvent } from "./sync-event";

export type MeliError =
  | { kind: "needs-reauth" }
  | { kind: "rate-limited" }
  | { kind: "rejected"; message: string }
  | { kind: "not-found" }
  | { kind: "unavailable"; message: string };

/** Port: Mercado Libre's OAuth, before there is an account. */
export interface MercadoLibreAuth {
  authorizeUrl(input: { state: string; codeChallenge: string }): string;
  exchange(code: string, codeVerifier: string): Promise<Result<TokenSet, MeliError>>;
  whoAmI(accessToken: string): Promise<Result<{ sellerId: string; nickname: string }, MeliError>>;
}

/** Port: Mercado Libre for one connected account; it gets and refreshes its own tokens. */
export interface MercadoLibreApi {
  listings(): Promise<Result<RemoteListing[], MeliError>>;
  listing(itemId: string): Promise<Result<RemoteListing, MeliError>>;
  /** The only write AMIR makes: the available quantity (1 reactivates, 0 pauses). */
  setQuantity(itemId: string, quantity: number): Promise<Result<void, MeliError>>;
  ordersUpdatedSince(since: Date): Promise<Result<RemoteOrder[], MeliError>>;
  order(orderId: string): Promise<Result<RemoteOrder, MeliError>>;
}

/** Port: PKCE and the OAuth state. */
export interface PkceSource {
  create(): { state: string; codeVerifier: string; codeChallenge: string };
}

export type ConnectError = { kind: "other-account-connected"; nickname: string } | { kind: "seller-taken" };

export interface AccountRepository {
  current(): Promise<Account | null>;
  /** Stores the account and its tokens (encrypted by the adapter). Reconnecting the same seller keeps everything. */
  connect(input: { ownerId: OwnerId; sellerId: string; nickname: string; tokens: TokenSet }, now: Date): Promise<Result<Account, ConnectError>>;
  markNeedsReauth(): Promise<void>;
  /** Deletes the tokens and the account row; listings, orders and events stay. */
  disconnect(): Promise<void>;
  advanceCursor(cursor: Date, syncedAt: Date): Promise<void>;
}

export interface ListingRepository {
  all(): Promise<Listing[]>;
  byItem(itemId: string): Promise<Listing | null>;
  byProduct(productId: LinkedProductId): Promise<Listing | null>;
  upsert(listings: RemoteListing[], now: Date): Promise<void>;
  updateState(itemId: string, state: ListingState, now: Date): Promise<void>;
  link(itemId: string, productId: LinkedProductId): Promise<Result<void, { kind: "already-linked" }>>;
  unlink(itemId: string): Promise<void>;
  pictures(productIds: LinkedProductId[]): Promise<Map<LinkedProductId, string>>;
}

export interface OrderEntry {
  orderId: string;
  itemId: string;
  quantity: number;
  status: OrderRecord;
  flagReason: string | null;
  productId: LinkedProductId | null;
  paidAt: Date | null;
  createdAt: Date;
}

export interface OrderRepository {
  status(orderId: string): Promise<OrderRecord | null>;
  /** Records an order line; false when that order was already recorded (the idempotency key). */
  claim(entry: Omit<OrderEntry, "createdAt">, now: Date): Promise<boolean>;
  setStatus(orderId: string, status: OrderRecord, flagReason: string | null): Promise<void>;
  needingAttention(limit: number): Promise<OrderEntry[]>;
}

export interface SyncLog {
  add(event: SyncEvent): Promise<void>;
  recent(limit: number): Promise<SyncEvent[]>;
}

export type SaleError = { kind: "insufficient"; available: number } | { kind: "archived" } | { kind: "not-found" };

/** Port: what marketplace needs of the inventory, implemented over its public API. */
export interface InventoryGateway {
  productsForMatch(): Promise<ProductForMatch[]>;
  stockOf(productId: LinkedProductId): Promise<number | null>;
  recordSale(input: { productId: LinkedProductId; quantity: number; reason: string; userId: OwnerId; now: Date }): Promise<Result<{ newStock: number }, SaleError>>;
  createProduct(input: { ownerId: OwnerId; name: string; concentration: string; sizeMl: string; initialStock: string; now: Date }): Promise<Result<LinkedProductId, { kind: "invalid"; message: string }>>;
}

/** What a marketplace unit of work binds to one owner-scoped transaction. */
export interface MarketplaceRepos {
  accounts: AccountRepository;
  listings: ListingRepository;
  orders: OrderRepository;
  log: SyncLog;
  inventory: InventoryGateway;
}
