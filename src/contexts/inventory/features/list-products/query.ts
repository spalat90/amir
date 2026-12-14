import type { UnitOfWork } from "@/shared/kernel/unit-of-work";
import { type InventoryRepos, NO_PICTURES, type ProductListItem, type ProductPictures } from "../../domain/ports";
import { type StockStatus, stockStatus } from "../../domain/stock-status";
import { STATUS_LABEL } from "../labels";

export interface ProductRow extends ProductListItem {
  status: StockStatus;
  statusLabel: string;
  pictureUrl: string | null;
}

/** The inventory table: active or archived products, optionally matching a search. */
export class ListProducts {
  constructor(private readonly deps: { unit: UnitOfWork<InventoryRepos>; pictures?: ProductPictures }) {}

  async execute(input: { search: string; archived: boolean }): Promise<ProductRow[]> {
    const items = await this.deps.unit.run(({ products }) => products.list(input));
    const pictures = await (this.deps.pictures ?? NO_PICTURES).forProducts(items.map((i) => i.id));
    return items.map((item) => {
      const status = stockStatus(item.stock, item.minStock);
      return { ...item, status, statusLabel: STATUS_LABEL[status], pictureUrl: pictures.get(item.id) ?? null };
    });
  }
}
