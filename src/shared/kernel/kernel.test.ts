import { describe, expect, it } from "vitest";
import { FixedClock, isoDate } from "./clock";
import { newId } from "./ids";
import { err, ok } from "./result";

describe("Clock", () => {
  it("knows today in Buenos Aires, not in UTC", () => {
    // 01:30 UTC on the 14th is still the 13th in Buenos Aires (UTC−3).
    expect(new FixedClock(new Date("2026-12-14T01:30:00Z")).today()).toBe("2026-12-13");
  });

  it("advances", () => {
    const clock = new FixedClock(new Date("2026-12-13T12:00:00Z"));
    clock.advance(60_000);
    expect(clock.now().toISOString()).toBe("2026-12-13T12:01:00.000Z");
  });

  it("refuses what is not a date", () => {
    expect(() => isoDate("13/12/2026")).toThrow("Not a date");
  });
});

describe("Result and Id", () => {
  it("carries a value or an error", () => {
    expect(ok(1)).toEqual({ ok: true, value: 1 });
    expect(err({ kind: "nope" })).toEqual({ ok: false, error: { kind: "nope" } });
  });

  it("makes distinct uuids", () => {
    expect(newId<"X">()).not.toBe(newId<"X">());
  });
});
