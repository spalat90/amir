import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closeDb } from "@/server/db";
import { ownerId } from "@/shared/kernel/owner";
import { resetDatabase } from "./db";
import { asTestOwner, type TestOwner } from "./owners";
import { Product, type ProductFields, type ProductId } from "@/contexts/inventory/domain/product";
import type { MovementId } from "@/contexts/inventory/domain/stock";
import { fields } from "@/contexts/inventory/domain/test-helpers";
import { containsPattern, inventoryRepositories } from "@/contexts/inventory/infrastructure/drizzle-repositories";

const NOW = new Date("2026-12-13T15:00:00Z");

async function addProduct(owner: TestOwner, overrides: Partial<ProductFields> = {}, stock = 0) {
  const id = randomUUID() as ProductId;
  const result = await owner.run(async (tx) => {
    const repos = inventoryRepositories(tx);
    const added = await repos.products.add(Product.create(id, ownerId(owner.id), fields(overrides), NOW));
    if (added.ok) await repos.stock.open(id, stock, NOW);
    return added;
  });
  return { id, result };
}

beforeEach(resetDatabase);
afterAll(closeDb);

describe("DrizzleProductRepository", () => {
  it("rejects a SKU the owner already has (spec: Duplicate SKU)", async () => {
    const owner = await asTestOwner();
    await addProduct(owner, { sku: "XY-EDP-50" });
    const second = await addProduct(owner, { sku: "XY-EDP-50", name: "Otro" });
    expect(second.result).toEqual({ ok: false, error: { kind: "sku-taken" } });
    expect(await owner.run((tx) => inventoryRepositories(tx).products.list({ search: "", archived: false }))).toHaveLength(1);
  });

  it("treats a SKU with other case and spaces as the same (spec: Same SKU with different case)", async () => {
    const owner = await asTestOwner();
    await addProduct(owner, { sku: "xy-edp-50" });
    // The domain trims; the database compares lower(sku).
    expect((await addProduct(owner, { sku: "XY-EDP-50" })).result).toEqual({ ok: false, error: { kind: "sku-taken" } });
  });

  it("lets another owner use the same SKU (spec: Same SKU for another owner)", async () => {
    const a = await asTestOwner();
    const b = await asTestOwner();
    await addProduct(a, { sku: "XY-EDP-50" });
    expect((await addProduct(b, { sku: "XY-EDP-50" })).result).toEqual({ ok: true, value: undefined });
  });

  it("rejects editing to a taken SKU and keeps the transaction usable", async () => {
    const owner = await asTestOwner();
    await addProduct(owner, { sku: "A-1" });
    const { id } = await addProduct(owner, { sku: "B-2" });
    const { result, after } = await owner.run(async (tx) => {
      const repos = inventoryRepositories(tx);
      const product = (await repos.products.find(id))!;
      product.edit(fields({ sku: "a-1" }), NOW);
      const result = await repos.products.save(product);
      return { result, after: (await repos.products.find(id))!.snapshot().sku };
    });
    expect(result).toEqual({ ok: false, error: { kind: "sku-taken" } });
    expect(after).toBe("B-2");
  });

  it("searches part of the name or the brand, any case (spec: Search by part of the name or brand)", async () => {
    const owner = await asTestOwner();
    await addProduct(owner, { sku: null, name: "Perfume Y" });
    await addProduct(owner, { sku: null, name: "Agua Z", brand: "Otra" });
    const search = (term: string) =>
      owner.run(async (tx) => (await inventoryRepositories(tx).products.list({ search: term, archived: false })).map((p) => p.name));
    expect(await search("PERFUME y")).toEqual(["Perfume Y"]);
    expect(await search("otra")).toEqual(["Agua Z"]);
    expect(await search("%")).toEqual([]);
  });

  it("stores any number of products without a SKU", async () => {
    const owner = await asTestOwner();
    expect((await addProduct(owner, { sku: null, name: "A" })).result.ok).toBe(true);
    expect((await addProduct(owner, { sku: null, name: "B" })).result.ok).toBe(true);
  });

  it("lists active and archived products apart, with their stock", async () => {
    const owner = await asTestOwner();
    const { id } = await addProduct(owner, { sku: "OLD" }, 4);
    await addProduct(owner, { sku: "NEW" }, 1);
    await owner.run(async (tx) => {
      const repos = inventoryRepositories(tx);
      const product = (await repos.products.find(id))!;
      product.archive(NOW);
      await repos.products.save(product);
    });
    const list = (archived: boolean) => owner.run((tx) => inventoryRepositories(tx).products.list({ search: "", archived }));
    expect((await list(false)).map((p) => p.sku)).toEqual(["NEW"]);
    expect(await list(true)).toMatchObject([{ sku: "OLD", stock: 4, archived: true }]);
  });
});

describe("containsPattern", () => {
  it("escapes the ILIKE wildcards", () => {
    expect(containsPattern("50%_a\\b")).toBe("%50\\%\\_a\\\\b%");
  });
});

describe("row level security", () => {
  it("hides another owner's products (spec: Another owner's products are invisible)", async () => {
    const a = await asTestOwner();
    const b = await asTestOwner();
    await addProduct(b, { sku: "B-ONLY", name: "Solo de B" });
    const seen = await a.run((tx) => inventoryRepositories(tx).products.list({ search: "", archived: false }));
    const searched = await a.run((tx) => inventoryRepositories(tx).products.list({ search: "solo", archived: false }));
    expect(seen).toEqual([]);
    expect(searched).toEqual([]);
  });

  it("treats another owner's product as missing (spec: Another owner's product cannot be changed)", async () => {
    const a = await asTestOwner();
    const b = await asTestOwner();
    const { id } = await addProduct(b, { sku: "B-1" }, 5);
    const seenByA = await a.run(async (tx) => {
      const repos = inventoryRepositories(tx);
      await repos.stock.set(id, 0, NOW); // matches no row under RLS
      return { product: await repos.products.find(id), level: await repos.stock.lock(id) };
    });
    expect(seenByA).toEqual({ product: null, level: null });
    expect(await b.run((tx) => inventoryRepositories(tx).stock.current(id))).toBe(5);
  });

  it("filters at the database, whatever the query asks (spec: Isolation holds at the database)", async () => {
    const a = await asTestOwner();
    const b = await asTestOwner();
    await addProduct(a, { sku: "A-1" });
    await addProduct(b, { sku: "B-1" });
    const owners = await a.run(async (tx) => {
      const result = await tx.execute<{ owner_id: string }>(sql`select owner_id from inventory.products`);
      return result.rows.map((row) => row.owner_id);
    });
    expect(owners).toEqual([a.id]);
  });

  it("refuses inserting a row for another owner", async () => {
    const a = await asTestOwner();
    const b = await asTestOwner();
    await expect(
      a.run((tx) =>
        tx.execute(sql`insert into inventory.products (id, owner_id, sku, name, created_at, updated_at)
                       values (${randomUUID()}, ${b.id}, 'X', 'X', now(), now())`),
      ),
    ).rejects.toThrow();
  });

  it("refuses changing or deleting a movement: they are append-only", async () => {
    const owner = await asTestOwner();
    const { id } = await addProduct(owner, {}, 0);
    const movementId = randomUUID() as MovementId;
    await owner.run((tx) =>
      inventoryRepositories(tx).movements.append({
        id: movementId,
        productId: id,
        userId: ownerId(owner.id),
        type: "IN",
        delta: 2,
        previousStock: 0,
        newStock: 2,
        reason: null,
        createdAt: NOW,
      }),
    );
    await expect(owner.run((tx) => tx.execute(sql`update inventory.stock_movements set reason = 'x'`))).rejects.toThrow();
    await expect(owner.run((tx) => tx.execute(sql`delete from inventory.stock_movements`))).rejects.toThrow();
    expect(await owner.run((tx) => inventoryRepositories(tx).movements.forProduct(id, 10))).toHaveLength(1);
  });

  it("refuses a negative stock at the database", async () => {
    const owner = await asTestOwner();
    const { id } = await addProduct(owner, {}, 1);
    await expect(owner.run((tx) => inventoryRepositories(tx).stock.set(id, -1, NOW))).rejects.toThrow();
  });
});
