import { sql } from "drizzle-orm";
import { boolean, check, index, integer, pgPolicy, pgSchema, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { authenticatedRole, authUsers } from "drizzle-orm/supabase";

export const marketplace = pgSchema("marketplace");

/** RLS: a row is the signed-in user's when its owner is auth.uid(). */
const isOwner = sql`owner_id = (select auth.uid())`;
const ownerColumn = () =>
  uuid("owner_id")
    .notNull()
    .default(sql`auth.uid()`)
    .references(() => authUsers.id);
type Operation = "select" | "insert" | "update" | "delete";
const ownerPolicies = (table: string, operations: Operation[]) =>
  operations.map((operation) =>
    pgPolicy(`${table}_owner_${operation}`, {
      for: operation,
      to: authenticatedRole,
      ...(operation === "insert" ? { withCheck: isOwner } : operation === "update" ? { using: isOwner, withCheck: isOwner } : { using: isOwner }),
    }),
  );

/** The owner's connected seller account and its encrypted tokens. Deleted on disconnect. */
export const meliAccounts = marketplace.table(
  "meli_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: ownerColumn().unique(),
    /** One owner per seller, across all owners: the second connection of a seller is refused. */
    sellerId: text("seller_id").notNull().unique(),
    nickname: text("nickname").notNull(),
    accessTokenEnc: text("access_token_enc").notNull(),
    refreshTokenEnc: text("refresh_token_enc").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    status: text("status").notNull().default("connected"),
    ordersCursor: timestamp("orders_cursor", { withTimezone: true }),
    lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
    connectedAt: timestamp("connected_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    check("meli_accounts_status_known", sql`${t.status} in ('connected', 'needs_reauth')`),
    ...ownerPolicies("meli_accounts", ["select", "insert", "update", "delete"]),
  ],
);

/** The seller's listings as last imported, and the product each is linked to. */
export const meliListings = marketplace.table(
  "meli_listings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: ownerColumn(),
    itemId: text("item_id").notNull(),
    title: text("title").notNull(),
    sku: text("sku"),
    status: text("status").notNull(),
    subStatus: text("sub_status").array().notNull().default(sql`'{}'::text[]`),
    availableQuantity: integer("available_quantity").notNull(),
    permalink: text("permalink").notNull(),
    pictureUrl: text("picture_url"),
    hasVariations: boolean("has_variations").notNull().default(false),
    /** The inventory product, as a plain uuid: no foreign key crosses contexts. */
    productId: uuid("product_id"),
    importedAt: timestamp("imported_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    unique("meli_listings_owner_item_key").on(t.ownerId, t.itemId),
    uniqueIndex("meli_listings_product_key").on(t.ownerId, t.productId).where(sql`${t.productId} is not null`),
    ...ownerPolicies("meli_listings", ["select", "insert", "update"]),
  ],
);

/** Every order line AMIR has handled. (owner, order, item) is the idempotency key. */
export const meliOrders = marketplace.table(
  "meli_orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: ownerColumn(),
    orderId: text("order_id").notNull(),
    itemId: text("item_id").notNull(),
    quantity: integer("quantity").notNull(),
    status: text("status").notNull(),
    flagReason: text("flag_reason"),
    productId: uuid("product_id"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    unique("meli_orders_owner_order_item_key").on(t.ownerId, t.orderId, t.itemId),
    check("meli_orders_status_known", sql`${t.status} in ('applied', 'flagged', 'unlinked', 'cancelled_after_sale')`),
    check("meli_orders_quantity_positive", sql`${t.quantity} > 0`),
    ...ownerPolicies("meli_orders", ["select", "insert", "update"]),
  ],
);

/** What the integration did, append-only. */
export const syncEvents = marketplace.table(
  "sync_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: ownerColumn(),
    kind: text("kind").notNull(),
    message: text("message").notNull(),
    itemId: text("item_id"),
    orderId: text("order_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    check("sync_events_kind_known", sql`${t.kind} in ('import', 'poll', 'sale', 'listing_update', 'warning', 'error')`),
    index("sync_events_owner_recent").on(t.ownerId, t.createdAt.desc()),
    ...ownerPolicies("sync_events", ["select", "insert"]),
  ],
);
