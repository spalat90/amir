import "server-only";
import { and, desc, eq, ilike, isNotNull, isNull, or, sql } from "drizzle-orm";
import type { Db } from "@/server/db";
import type { OwnerId } from "@/shared/kernel/owner";
import { err, ok, type Result } from "@/shared/kernel/result";
import type {
  InventoryRepos,
  MovementRepository,
  MovementWithProduct,
  ProductListItem,
  ProductListQuery,
  ProductRepository,
  SkuTaken,
  StockRepository,
} from "../domain/ports";
import { type Concentration, Product, type ProductId } from "../domain/product";
import type { Movement, MovementId, StockLevel } from "../domain/stock";
import { products, stock, stockMovements } from "./schema";

/** Repositories bound to one owner-scoped transaction: RLS shows them the owner's rows only. */
export function inventoryRepositories(db: Db): InventoryRepos {
  return {
    products: new DrizzleProductRepository(db),
    stock: new DrizzleStockRepository(db),
    movements: new DrizzleMovementRepository(db),
  };
}

const UNIQUE_VIOLATION = "23505";

/** Runs a write in a savepoint so a unique violation leaves the outer transaction usable. */
async function unlessSkuTaken(db: Db, write: (tx: Db) => Promise<unknown>): Promise<Result<void, SkuTaken>> {
  try {
    await db.transaction(async (tx) => {
      await write(tx);
    });
    return ok(undefined);
  } catch (error) {
    if (pgCode(error) === UNIQUE_VIOLATION) return err({ kind: "sku-taken" });
    throw error;
  }
}

function pgCode(error: unknown): string | undefined {
  // Drizzle wraps the driver's error; the pg error with its SQLSTATE is the cause.
  for (let e: unknown = error; e && typeof e === "object"; e = (e as { cause?: unknown }).cause) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === "string") return code;
  }
  return undefined;
}

/** `%term%` for ILIKE, with the wildcards and the escape character taken literally. */
export function containsPattern(term: string): string {
  return `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

class DrizzleProductRepository implements ProductRepository {
  constructor(private readonly db: Db) {}

  add(product: Product): Promise<Result<void, SkuTaken>> {
    const p = product.snapshot();
    return unlessSkuTaken(this.db, (tx) => tx.insert(products).values({ ...p }));
  }

  save(product: Product): Promise<Result<void, SkuTaken>> {
    const p = product.snapshot();
    const changes = {
      sku: p.sku,
      name: p.name,
      brand: p.brand,
      concentration: p.concentration,
      sizeMl: p.sizeMl,
      description: p.description,
      minStock: p.minStock,
      archivedAt: p.archivedAt,
      updatedAt: p.updatedAt,
    };
    return unlessSkuTaken(this.db, (tx) => tx.update(products).set(changes).where(eq(products.id, p.id)));
  }

  async find(id: ProductId): Promise<Product | null> {
    const [row] = await this.db.select().from(products).where(eq(products.id, id));
    if (!row) return null;
    return Product.restore({
      ...row,
      id: row.id as ProductId,
      ownerId: row.ownerId as OwnerId,
      concentration: row.concentration as Concentration | null,
    });
  }

  async list(query: ProductListQuery): Promise<ProductListItem[]> {
    const term = query.search.trim();
    const pattern = containsPattern(term);
    const rows = await this.db
      .select({
        id: products.id,
        sku: products.sku,
        name: products.name,
        brand: products.brand,
        concentration: products.concentration,
        sizeMl: products.sizeMl,
        minStock: products.minStock,
        stock: stock.physicalStock,
        archivedAt: products.archivedAt,
      })
      .from(products)
      .innerJoin(stock, eq(stock.productId, products.id))
      .where(
        and(
          query.archived ? isNotNull(products.archivedAt) : isNull(products.archivedAt),
          term ? or(ilike(products.name, pattern), ilike(products.brand, pattern)) : undefined,
        ),
      )
      .orderBy(sql`${products.brand} asc nulls first`, products.name, sql`${products.sizeMl} asc nulls first`);
    return rows.map(({ archivedAt, ...row }) => ({
      ...row,
      id: row.id as ProductId,
      concentration: row.concentration as Concentration | null,
      archived: archivedAt !== null,
    }));
  }
}

class DrizzleStockRepository implements StockRepository {
  constructor(private readonly db: Db) {}

  async open(productId: ProductId, physicalStock: number, now: Date): Promise<void> {
    await this.db.insert(stock).values({ productId, physicalStock, updatedAt: now });
  }

  async lock(productId: ProductId): Promise<StockLevel | null> {
    // Locks the inventory row only; a concurrent change to the same product waits here.
    // Raw SQL: Drizzle's `for update of` names the table schema-qualified, which Postgres rejects.
    const result = await this.db.execute<{ stock: number; archived: boolean }>(sql`
      select i.physical_stock as stock, p.archived_at is not null as archived
      from inventory.inventory i
      join inventory.products p on p.id = i.product_id
      where i.product_id = ${productId}
      for update of i`);
    const row = result.rows[0];
    return row ? { productId, stock: row.stock, archived: row.archived } : null;
  }

  async set(productId: ProductId, physicalStock: number, now: Date): Promise<void> {
    await this.db.update(stock).set({ physicalStock, updatedAt: now }).where(eq(stock.productId, productId));
  }

  async current(productId: ProductId): Promise<number | null> {
    const [row] = await this.db.select({ stock: stock.physicalStock }).from(stock).where(eq(stock.productId, productId));
    return row?.stock ?? null;
  }
}

const movementColumns = {
  id: stockMovements.id,
  productId: stockMovements.productId,
  userId: stockMovements.userId,
  type: stockMovements.movementType,
  delta: stockMovements.quantityDelta,
  previousStock: stockMovements.previousStock,
  newStock: stockMovements.newStock,
  reason: stockMovements.reason,
  createdAt: stockMovements.createdAt,
};

type MovementRow = Omit<Movement, "id" | "productId" | "userId"> & { id: string; productId: string; userId: string };

const toMovement = (row: MovementRow): Movement => ({
  ...row,
  id: row.id as MovementId,
  productId: row.productId as ProductId,
  userId: row.userId as OwnerId,
});

class DrizzleMovementRepository implements MovementRepository {
  constructor(private readonly db: Db) {}

  async append(m: Movement): Promise<void> {
    await this.db.insert(stockMovements).values({
      id: m.id,
      productId: m.productId,
      userId: m.userId,
      movementType: m.type,
      quantityDelta: m.delta,
      previousStock: m.previousStock,
      newStock: m.newStock,
      reason: m.reason,
      createdAt: m.createdAt,
    });
  }

  async forProduct(productId: ProductId, limit: number): Promise<Movement[]> {
    const rows = await this.db
      .select(movementColumns)
      .from(stockMovements)
      .where(eq(stockMovements.productId, productId))
      .orderBy(desc(stockMovements.createdAt), desc(stockMovements.seq))
      .limit(limit);
    return rows.map(toMovement);
  }

  async recent(limit: number): Promise<MovementWithProduct[]> {
    const rows = await this.db
      .select({ ...movementColumns, productSku: products.sku, productName: products.name })
      .from(stockMovements)
      .innerJoin(products, eq(products.id, stockMovements.productId))
      .orderBy(desc(stockMovements.createdAt), desc(stockMovements.seq))
      .limit(limit);
    return rows.map((row) => ({ ...toMovement(row), productSku: row.productSku, productName: row.productName }));
  }
}
