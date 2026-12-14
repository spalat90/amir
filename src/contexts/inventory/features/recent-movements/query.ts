import type { UnitOfWork } from "@/shared/kernel/unit-of-work";
import { type InventoryRepos, type MovementWithProduct, NO_PICTURES, type ProductPictures } from "../../domain/ports";

export const RECENT_LIMIT = 100;

/** The owner's latest movements across products, newest first. */
export class RecentMovements {
  constructor(private readonly deps: { unit: UnitOfWork<InventoryRepos>; pictures?: ProductPictures }) {}

  async execute(limit = RECENT_LIMIT): Promise<(MovementWithProduct & { pictureUrl: string | null })[]> {
    const movements = await this.deps.unit.run((repos) => repos.movements.recent(limit));
    const pictures = await (this.deps.pictures ?? NO_PICTURES).forProducts([...new Set(movements.map((m) => m.productId))]);
    return movements.map((m) => ({ ...m, pictureUrl: pictures.get(m.productId) ?? null }));
  }
}
