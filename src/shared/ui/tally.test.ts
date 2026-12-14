import { describe, expect, it } from "vitest";
import { TALLY_CAP, tallySlots } from "./tally";

describe("tallySlots", () => {
  it("draws one full bottle per unit", () => {
    expect(tallySlots(3, null)).toEqual(["full", "full", "full"]);
  });

  it("outlines the missing bottles up to the minimum", () => {
    expect(tallySlots(2, 5)).toEqual(["full", "full", "wanted", "wanted", "wanted"]);
  });

  it("shows only full bottles at or above the minimum", () => {
    expect(tallySlots(5, 5)).toEqual(Array(5).fill("full"));
    expect(tallySlots(6, 2)).toEqual(Array(6).fill("full"));
  });

  it("shows an empty shelf as outlines (or one when there is no minimum)", () => {
    expect(tallySlots(0, 2)).toEqual(["wanted", "wanted"]);
    expect(tallySlots(0, null)).toEqual(["wanted"]);
  });

  it("caps the drawing at TALLY_CAP bottles", () => {
    expect(tallySlots(40, null)).toHaveLength(TALLY_CAP);
    expect(tallySlots(8, 30)).toEqual([...Array(8).fill("full"), "wanted", "wanted"]);
  });
});
