import { describe, expect, it } from "vitest";
import { stockStatus } from "./stock-status";

describe("stockStatus", () => {
  it("comes from the stock and the minimum (spec: Status from stock and minimum)", () => {
    expect([stockStatus(0, 2), stockStatus(2, 2), stockStatus(3, 2), stockStatus(1, null)]).toEqual(["out", "low", "ok", "ok"]);
  });
});
