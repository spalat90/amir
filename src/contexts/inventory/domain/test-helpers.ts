import type { OwnerId } from "@/shared/kernel/owner";
import type { ProductFields, ProductId, ProductInput } from "./product";
import type { MovementContext, MovementId, StockLevel } from "./stock";

export const OWNER = "11111111-1111-4111-8111-111111111111" as OwnerId;
export const PRODUCT = "22222222-2222-4222-8222-222222222222" as ProductId;
export const NOW = new Date("2026-12-13T15:00:00Z");

export const level = (stock: number, archived = false): StockLevel => ({ productId: PRODUCT, stock, archived });

export const context = (reason = ""): MovementContext => ({
  id: "33333333-3333-4333-8333-333333333333" as MovementId,
  userId: OWNER,
  reason,
  now: NOW,
});

export const input = (overrides: Partial<ProductInput> = {}): ProductInput => ({
  sku: "XY-EDP-50",
  name: "Perfume Y",
  brand: "Marca X",
  concentration: "edp",
  sizeMl: "50",
  description: "",
  minStock: "2",
  ...overrides,
});

export const fields = (overrides: Partial<ProductFields> = {}): ProductFields => ({
  sku: "XY-EDP-50",
  name: "Perfume Y",
  brand: "Marca X",
  concentration: "edp",
  sizeMl: 50,
  description: null,
  minStock: 2,
  ...overrides,
});
