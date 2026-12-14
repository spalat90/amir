import { describe, expect, it } from "vitest";
import { decideOrder } from "./order";
import { order } from "./test-helpers";

const linked = (id: string) => id === "MLA1";

describe("decideOrder", () => {
  it("applies a paid order for a linked listing", () => {
    expect(decideOrder(order(), linked, null)).toEqual({ decision: "apply", lines: [{ itemId: "MLA1", quantity: 1, linked: true }] });
  });

  it("waits for an order that is not paid yet (spec: Order not yet paid)", () => {
    for (const status of ["confirmed", "payment_required", "payment_in_process"]) {
      expect(decideOrder(order({ status }), linked, null)).toEqual({ decision: "wait" });
    }
  });

  it("records a sale of an unlinked listing without a product (spec: Order for an unlinked listing)", () => {
    expect(decideOrder(order({ items: [{ itemId: "MLA9", variationId: null, quantity: 1 }] }), linked, null)).toEqual({
      decision: "apply",
      lines: [{ itemId: "MLA9", quantity: 1, linked: false }],
    });
  });

  it("flags a cancellation of an applied order, never restocking (spec: Cancelled after the sale)", () => {
    expect(decideOrder(order({ status: "cancelled" }), linked, "applied")).toEqual({ decision: "flag-cancelled" });
    expect(decideOrder(order({ status: "cancelled" }), linked, null)).toEqual({ decision: "ignore" });
    expect(decideOrder(order({ status: "cancelled" }), linked, "cancelled_after_sale")).toEqual({ decision: "ignore" });
  });

  it("ignores an order already handled", () => {
    expect(decideOrder(order(), linked, "applied")).toEqual({ decision: "ignore" });
  });

  it("adds up the lines of the same listing", () => {
    const o = order({
      items: [
        { itemId: "MLA1", variationId: null, quantity: 1 },
        { itemId: "MLA1", variationId: null, quantity: 2 },
      ],
    });
    expect(decideOrder(o, linked, null)).toEqual({ decision: "apply", lines: [{ itemId: "MLA1", quantity: 3, linked: true }] });
  });
});
