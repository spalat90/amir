import { sql } from "drizzle-orm";
import { bigint, check, index, integer, pgPolicy, pgSchema, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { authenticatedRole, authUsers } from "drizzle-orm/supabase";

export const inventory = pgSchema("inventory");

export const movementType = inventory.enum("movement_type", ["INITIAL", "IN", "OUT", "ADJUSTMENT"]);

/** RLS: a row is the signed-in user's when its owner is auth.uid(). `(select …)` runs it once per query. */
const isOwner = sql`owner_id = (select auth.uid())`;
const ownerColumn = () =>
  uuid("owner_id")
    .notNull()
    .default(sql`auth.uid()`)
    .references(() => authUsers.id);
const ownerPolicies = (table: string, operations: ("select" | "insert" | "update")[]) =>
  operations.map((operation) =>
    pgPolicy(`${table}_owner_${operation}`, {
      for: operation,
      to: authenticatedRole,
      ...(operation === "insert" ? { withCheck: isOwner } : operation === "update" ? { using: isOwner, withCheck: isOwner } : { using: isOwner }),
    }),
  );

export const products = inventory.table(
  "products",
  {
    id: uuid("id").primaryKey(),
    ownerId: ownerColumn(),
    /** Optional: the seller does not use SKUs; unique per owner when stored. */
    sku: text("sku"),
    name: text("name").notNull(),
    brand: text("brand"),
    concentration: text("concentration"),
    sizeMl: integer("size_ml"),
    description: text("description"),
    minStock: integer("min_stock"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex("products_owner_sku_key").on(t.ownerId, sql`lower(${t.sku})`),
    check("products_sku_not_blank", sql`${t.sku} is null or btrim(${t.sku}) <> ''`),
    check("products_name_not_blank", sql`btrim(${t.name}) <> ''`),
    check("products_size_ml_positive", sql`${t.sizeMl} is null or ${t.sizeMl} > 0`),
    check("products_min_stock_not_negative", sql`${t.minStock} is null or ${t.minStock} >= 0`),
    check("products_concentration_known", sql`${t.concentration} is null or ${t.concentration} in ('edp', 'edt', 'parfum', 'cologne', 'other')`),
    ...ownerPolicies("products", ["select", "insert", "update"]),
  ],
);

export const stock = inventory.table(
  "inventory",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: ownerColumn(),
    productId: uuid("product_id")
      .notNull()
      .unique()
      .references(() => products.id),
    physicalStock: integer("physical_stock").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    check("inventory_physical_stock_not_negative", sql`${t.physicalStock} >= 0`),
    ...ownerPolicies("inventory", ["select", "insert", "update"]),
  ],
);

/** Append-only: no update or delete policy, so the database refuses both to the app. */
export const stockMovements = inventory.table(
  "stock_movements",
  {
    id: uuid("id").primaryKey(),
    ownerId: ownerColumn(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id),
    userId: uuid("user_id")
      .notNull()
      .default(sql`auth.uid()`)
      .references(() => authUsers.id),
    movementType: movementType("movement_type").notNull(),
    quantityDelta: integer("quantity_delta").notNull(),
    previousStock: integer("previous_stock").notNull(),
    newStock: integer("new_stock").notNull(),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    /** Insertion order: breaks ties between movements recorded in the same instant. */
    seq: bigint("seq", { mode: "number" }).generatedAlwaysAsIdentity(),
  },
  (t) => [
    check("stock_movements_delta_not_zero", sql`${t.quantityDelta} <> 0`),
    check("stock_movements_arithmetic", sql`${t.newStock} = ${t.previousStock} + ${t.quantityDelta}`),
    check("stock_movements_new_stock_not_negative", sql`${t.newStock} >= 0`),
    index("stock_movements_owner_recent").on(t.ownerId, t.createdAt.desc(), t.seq.desc()),
    index("stock_movements_product_recent").on(t.productId, t.createdAt.desc(), t.seq.desc()),
    ...ownerPolicies("stock_movements", ["select", "insert"]),
  ],
);
