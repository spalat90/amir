import { describe, expect, it } from "vitest";
import { Product, parseProductId, parseProductInput, skuKey } from "./product";
import { NOW, OWNER, PRODUCT, fields, input } from "./test-helpers";

describe("parseProductInput", () => {
  it("reads a perfume presentation, blank optional fields as null", () => {
    expect(parseProductInput(input({ brand: " ", description: "", minStock: "" }))).toEqual({
      ok: true,
      value: { sku: "XY-EDP-50", name: "Perfume Y", brand: null, concentration: "edp", sizeMl: 50, description: null, minStock: null },
    });
  });

  it("trims the SKU as typed", () => {
    const parsed = parseProductInput(input({ sku: "  xy-edp-50 " }));
    expect(parsed.ok && parsed.value.sku).toBe("xy-edp-50");
  });

  it("refuses a size of 0 ml or a negative minimum, naming the field (spec: Invalid size or minimum)", () => {
    expect(parseProductInput(input({ sizeMl: "0", minStock: "-1" }))).toEqual({
      ok: false,
      error: {
        kind: "invalid-product",
        problems: [
          { field: "sizeMl", problem: "not-positive" },
          { field: "minStock", problem: "not-a-whole-number" },
        ],
      },
    });
    expect(parseProductInput(input({ sizeMl: "7.5" })).ok).toBe(false);
  });

  it("requires only the name (spec: Missing name)", () => {
    expect(parseProductInput(input({ name: "" }))).toEqual({
      ok: false,
      error: { kind: "invalid-product", problems: [{ field: "name", problem: "required" }] },
    });
  });

  it("asks no SKU: left out or blank, there is none", () => {
    const { sku: _left, ...withoutSku } = input();
    expect(parseProductInput(withoutSku)).toMatchObject({ ok: true, value: { sku: null } });
    expect(parseProductInput(input({ sku: " " }))).toMatchObject({ ok: true, value: { sku: null } });
  });

  it("accepts only the known concentrations", () => {
    expect(parseProductInput(input({ concentration: "EDT" })).ok).toBe(true);
    expect(parseProductInput(input({ concentration: "extrait" })).ok).toBe(false);
  });
});

describe("skuKey", () => {
  it("ignores case and surrounding spaces", () => {
    expect(skuKey(" XY-EDP-50 ")).toBe(skuKey("xy-edp-50"));
  });
});

describe("Product", () => {
  it("archives keeping everything else (spec: Archiving)", () => {
    const product = Product.create(PRODUCT, OWNER, fields(), NOW);
    const later = new Date(NOW.getTime() + 1000);
    expect(product.archive(later).ok).toBe(true);
    expect(product.isArchived).toBe(true);
    expect(product.snapshot()).toMatchObject({ ...fields(), archivedAt: later });
    expect(product.archive(later)).toEqual({ ok: false, error: { kind: "already-archived" } });
  });

  it("restores an archived product (spec: Restoring)", () => {
    const product = Product.create(PRODUCT, OWNER, fields(), NOW);
    product.archive(NOW);
    expect(product.unarchive(NOW).ok).toBe(true);
    expect(product.isArchived).toBe(false);
    expect(product.unarchive(NOW)).toEqual({ ok: false, error: { kind: "not-archived" } });
  });

  it("edits its fields", () => {
    const product = Product.create(PRODUCT, OWNER, fields(), NOW);
    product.edit(fields({ minStock: 5 }), NOW);
    expect(product.snapshot().minStock).toBe(5);
  });
});

describe("parseProductId", () => {
  it("accepts a uuid and nothing else", () => {
    expect(parseProductId("D87B40EC-E604-4FFD-986A-4CB08F90FF6C")).toBe("d87b40ec-e604-4ffd-986a-4cb08f90ff6c");
    expect(parseProductId("nuevo")).toBeNull();
  });
});
