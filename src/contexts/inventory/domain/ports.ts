import type { Result } from "@/shared/kernel/result";
import type { Concentration, Product, ProductId } from "./product";
import type { Movement, StockLevel } from "./stock";

export type SkuTaken = { kind: "sku-taken" };

/** A row of the inventory list: the product and its stock. */
export interface ProductListItem {
  id: ProductId;
  sku: string | null;
  name: string;
  brand: string | null;
  concentration: Concentration | null;
  sizeMl: number | null;
  minStock: number | null;
  stock: number;
  archived: boolean;
}

export interface ProductListQuery {
  /** Part of the SKU, the name or the brand, any case; blank lists everything. */
  search: string;
  archived: boolean;
}

/** A movement with the product it belongs to, for the movements page. */
export interface MovementWithProduct extends Movement {
  productSku: string | null;
  productName: string;
}

/** Port. Everything runs as the signed-in owner, so only their rows exist here. */
export interface ProductRepository {
  add(product: Product): Promise<Result<void, SkuTaken>>;
  save(product: Product): Promise<Result<void, SkuTaken>>;
  find(id: ProductId): Promise<Product | null>;
  list(query: ProductListQuery): Promise<ProductListItem[]>;
}

/** Port: one physical stock per product. */
export interface StockRepository {
  open(productId: ProductId, stock: number, now: Date): Promise<void>;
  /** The stock and the archived flag, locked until the unit of work ends; null for an unknown product. */
  lock(productId: ProductId): Promise<StockLevel | null>;
  set(productId: ProductId, stock: number, now: Date): Promise<void>;
  current(productId: ProductId): Promise<number | null>;
}

/** Port: append-only. */
export interface MovementRepository {
  append(movement: Movement): Promise<void>;
  forProduct(productId: ProductId, limit: number): Promise<Movement[]>;
  recent(limit: number): Promise<MovementWithProduct[]>;
}

/** What a unit of work binds to one transaction. */
export interface InventoryRepos {
  products: ProductRepository;
  stock: StockRepository;
  movements: MovementRepository;
}

/** Port: told after a product's stock change has been committed (the marketplace keeps its listing in line). */
export interface StockChanged {
  afterCommit(productId: ProductId, newStock: number): Promise<void>;
}

/** Port: a picture per product, when some other context has one (Mercado Libre listings). */
export interface ProductPictures {
  forProducts(ids: ProductId[]): Promise<Map<string, string>>;
}

export const IGNORE_STOCK_CHANGES: StockChanged = { afterCommit: async () => undefined };
export const NO_PICTURES: ProductPictures = { forProducts: async () => new Map() };
