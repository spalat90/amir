import type { UnitOfWork } from "@/shared/kernel/unit-of-work";
import { type InventoryRepos, NO_PICTURES, type ProductPictures } from "../../domain/ports";
import type { ProductId, ProductSnapshot } from "../../domain/product";
import type { Movement } from "../../domain/stock";
import { type StockStatus, stockStatus } from "../../domain/stock-status";
import { STATUS_LABEL } from "../labels";

export interface ProductDetail {
  product: ProductSnapshot;
  stock: number;
  status: StockStatus;
  statusLabel: string;
  movements: Movement[];
  pictureUrl: string | null;
}

export const HISTORY_LIMIT = 200;

/** One product, its stock and its movements, newest first. Null when it is not the owner's. */
export class GetProductHistory {
  constructor(private readonly deps: { unit: UnitOfWork<InventoryRepos>; pictures?: ProductPictures }) {}

  async execute(productId: ProductId): Promise<ProductDetail | null> {
    const detail = await this.read(productId);
    if (!detail) return null;
    const pictures = await (this.deps.pictures ?? NO_PICTURES).forProducts([productId]);
    return { ...detail, pictureUrl: pictures.get(productId) ?? null };
  }

  private read(productId: ProductId): Promise<Omit<ProductDetail, "pictureUrl"> | null> {
    return this.deps.unit.run(async ({ products, stock, movements }) => {
      const product = await products.find(productId);
      const current = await stock.current(productId);
      if (!product || current === null) return null;
      const snapshot = product.snapshot();
      const status = stockStatus(current, snapshot.minStock);
      return {
        product: snapshot,
        stock: current,
        status,
        statusLabel: STATUS_LABEL[status],
        movements: await movements.forProduct(productId, HISTORY_LIMIT),
      };
    });
  }
}
