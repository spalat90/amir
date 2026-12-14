import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, formatDelta, formatUnits } from "./format";

describe("format", () => {
  it("groups thousands the Argentine way", () => {
    expect(formatUnits(1234)).toBe("1.234");
  });

  it("signs a stock change", () => {
    expect(formatDelta(5)).toBe("+5");
    expect(formatDelta(-3)).toBe("−3");
    expect(formatDelta(0)).toBe("0");
  });

  it("shows a moment in Buenos Aires time", () => {
    expect(formatDateTime(new Date("2026-12-13T19:30:00Z"))).toMatch(/13\/12\/26.*16:30/);
  });

  it("turns an ISO date around", () => {
    expect(formatDate("2026-12-13")).toBe("13/12/2026");
  });
});
