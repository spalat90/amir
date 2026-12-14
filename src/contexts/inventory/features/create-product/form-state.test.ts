import { describe, expect, it } from "vitest";
import { describeInvalid } from "./form-state";

describe("describeInvalid", () => {
  it("says which field is wrong, in Spanish", () => {
    expect(
      describeInvalid({
        kind: "invalid-product",
        problems: [
          { field: "sku", problem: "required" },
          { field: "sizeMl", problem: "not-positive" },
        ],
      }),
    ).toEqual({ sku: "Es obligatorio.", sizeMl: "Tiene que ser mayor que cero." });
  });
});
