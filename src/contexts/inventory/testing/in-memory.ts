import { err, ok, type Result } from "@/shared/kernel/result";
import type { UnitOfWork } from "@/shared/kernel/unit-of-work";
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
import { Product, type ProductId, type ProductSnapshot, skuKey } from "../domain/product";
import type { Movement, StockLevel } from "../domain/stock";

interface State {
  products: Map<ProductId, ProductSnapshot>;
  stock: Map<ProductId, number>;
  movements: Movement[];
}

const copy = (state: State): State => ({
  products: new Map([...state.products].map(([id, p]) => [id, { ...p }])),
  stock: new Map(state.stock),
  movements: state.movements.map((m) => ({ ...m })),
});

/** The whole inventory of one owner in memory, behind the same ports as the database. */
export class InMemoryInventory implements UnitOfWork<InventoryRepos> {
  state: State = { products: new Map(), stock: new Map(), movements: [] };
  /** Makes the next movement append throw, like a failing insert. */
  failNextAppend = false;

  readonly repos: InventoryRepos = {
    products: new InMemoryProducts(this),
    stock: new InMemoryStock(this),
    movements: new InMemoryMovements(this),
  };

  /** Rolls everything back when the work throws, like the transaction it stands in for. */
  async run<T>(work: (repos: InventoryRepos) => Promise<T>): Promise<T> {
    const before = copy(this.state);
    try {
      return await work(this.repos);
    } catch (error) {
      this.state = before;
      throw error;
    }
  }
}

class InMemoryProducts implements ProductRepository {
  constructor(private readonly db: InMemoryInventory) {}

  private taken(product: ProductSnapshot): boolean {
    return [...this.db.state.products.values()].some(
      (other) =>
        product.sku !== null &&
        other.sku !== null &&
        other.id !== product.id &&
        other.ownerId === product.ownerId &&
        skuKey(other.sku) === skuKey(product.sku),
    );
  }

  async add(product: Product): Promise<Result<void, SkuTaken>> {
    return this.save(product);
  }

  async save(product: Product): Promise<Result<void, SkuTaken>> {
    const snapshot = product.snapshot();
    if (this.taken(snapshot)) return err({ kind: "sku-taken" });
    this.db.state.products.set(snapshot.id, snapshot);
    return ok(undefined);
  }

  async find(id: ProductId): Promise<Product | null> {
    const snapshot = this.db.state.products.get(id);
    return snapshot ? Product.restore(snapshot) : null;
  }

  async list(query: ProductListQuery): Promise<ProductListItem[]> {
    const term = query.search.trim().toLowerCase();
    return [...this.db.state.products.values()]
      .filter((p) => (p.archivedAt !== null) === query.archived)
      .filter((p) => !term || [p.name, p.brand ?? ""].some((text) => text.toLowerCase().includes(term)))
      .map((p) => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        brand: p.brand,
        concentration: p.concentration,
        sizeMl: p.sizeMl,
        minStock: p.minStock,
        stock: this.db.state.stock.get(p.id) ?? 0,
        archived: p.archivedAt !== null,
      }))
      .sort((a, b) => (a.brand ?? "").localeCompare(b.brand ?? "") || a.name.localeCompare(b.name) || (a.sizeMl ?? 0) - (b.sizeMl ?? 0));
  }
}

class InMemoryStock implements StockRepository {
  constructor(private readonly db: InMemoryInventory) {}

  async open(productId: ProductId, stock: number): Promise<void> {
    this.db.state.stock.set(productId, stock);
  }

  async lock(productId: ProductId): Promise<StockLevel | null> {
    const product = this.db.state.products.get(productId);
    const stock = this.db.state.stock.get(productId);
    if (!product || stock === undefined) return null;
    return { productId, stock, archived: product.archivedAt !== null };
  }

  async set(productId: ProductId, stock: number): Promise<void> {
    if (stock < 0) throw new Error("check constraint: physical_stock >= 0");
    this.db.state.stock.set(productId, stock);
  }

  async current(productId: ProductId): Promise<number | null> {
    return this.db.state.stock.get(productId) ?? null;
  }
}

class InMemoryMovements implements MovementRepository {
  constructor(private readonly db: InMemoryInventory) {}

  async append(movement: Movement): Promise<void> {
    if (this.db.failNextAppend) {
      this.db.failNextAppend = false;
      throw new Error("insert into stock_movements failed");
    }
    this.db.state.movements.push({ ...movement });
  }

  async forProduct(productId: ProductId, limit: number): Promise<Movement[]> {
    return this.newestFirst(this.db.state.movements.filter((m) => m.productId === productId)).slice(0, limit);
  }

  async recent(limit: number): Promise<MovementWithProduct[]> {
    return this.newestFirst(this.db.state.movements)
      .slice(0, limit)
      .map((m) => {
        const product = this.db.state.products.get(m.productId)!;
        return { ...m, productSku: product.sku, productName: product.name };
      });
  }

  private newestFirst(movements: Movement[]): Movement[] {
    // Stable on ties: later appends first, like ordering by (created_at, insertion) desc.
    return movements.map((m, i) => ({ m, i })).sort((a, b) => b.m.createdAt.getTime() - a.m.createdAt.getTime() || b.i - a.i).map(({ m }) => ({ ...m }));
  }
}
