import { describe, expect, it } from "vitest";
import { applyStockChange, initialMovement } from "./stock";
import { PRODUCT, context, level } from "./test-helpers";

const moved = (stock: number, change: Parameters<typeof applyStockChange>[1], reason = "") => {
  const result = applyStockChange(level(stock), change, context(reason));
  if (!result.ok) throw new Error(`refused: ${result.error.kind}`);
  return result.value;
};

describe("applyStockChange", () => {
  it("adds units with an IN movement (spec: Stock entry)", () => {
    expect(moved(10, { kind: "in", quantity: 5 })).toMatchObject({ type: "IN", delta: 5, previousStock: 10, newStock: 15 });
  });

  it("removes units with an OUT movement and its reason (spec: Stock exit)", () => {
    expect(moved(10, { kind: "out", quantity: 4 }, " venta en local ")).toMatchObject({
      type: "OUT",
      delta: -4,
      previousStock: 10,
      newStock: 6,
      reason: "venta en local",
    });
  });

  it("sets the count with an ADJUSTMENT movement (spec: Stock adjustment)", () => {
    expect(moved(10, { kind: "set", quantity: 7 })).toMatchObject({ type: "ADJUSTMENT", delta: -3, previousStock: 10, newStock: 7 });
  });

  it("adjusts upward too (spec: Adjustment upward)", () => {
    expect(moved(2, { kind: "set", quantity: 6 })).toMatchObject({ type: "ADJUSTMENT", delta: 4, previousStock: 2, newStock: 6 });
  });

  it("records nothing when the count does not change (spec: Adjustment to the same quantity)", () => {
    expect(applyStockChange(level(7), { kind: "set", quantity: 7 }, context())).toEqual({ ok: false, error: { kind: "unchanged" } });
  });

  it("refuses zero, negative or fractional entries and exits (spec: Entry or exit of zero or less)", () => {
    for (const quantity of [0, -2, 1.5]) {
      for (const kind of ["in", "out"] as const) {
        expect(applyStockChange(level(10), { kind, quantity }, context())).toEqual({ ok: false, error: { kind: "invalid-quantity" } });
      }
    }
  });

  it("refuses removing more than there is, saying what is available (spec: Removing more than there is)", () => {
    expect(applyStockChange(level(3), { kind: "out", quantity: 5 }, context())).toEqual({
      ok: false,
      error: { kind: "insufficient", available: 3 },
    });
  });

  it("refuses a negative count (spec: Setting a negative quantity)", () => {
    expect(applyStockChange(level(3), { kind: "set", quantity: -1 }, context())).toEqual({ ok: false, error: { kind: "invalid-quantity" } });
  });

  it("refuses any change on an archived product (spec: Entry on an archived product)", () => {
    expect(applyStockChange(level(3, true), { kind: "in", quantity: 1 }, context())).toEqual({ ok: false, error: { kind: "archived" } });
  });

  it("allows setting the count to zero", () => {
    expect(moved(4, { kind: "set", quantity: 0 })).toMatchObject({ delta: -4, newStock: 0 });
  });

  it("leaves a blank reason empty", () => {
    expect(moved(1, { kind: "in", quantity: 1 }, "   ").reason).toBeNull();
  });
});

describe("initialMovement", () => {
  it("records the initial stock from zero", () => {
    expect(initialMovement(PRODUCT, 12, context())).toMatchObject({
      ok: true,
      value: { type: "INITIAL", delta: 12, previousStock: 0, newStock: 12 },
    });
  });

  it("records nothing for zero", () => {
    expect(initialMovement(PRODUCT, 0, context())).toEqual({ ok: true, value: null });
  });
});
