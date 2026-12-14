import { describe, expect, it } from "vitest";
import type { ProductForMatch } from "./listing";
import { readPresentation, suggestByName, words } from "./name-match";
import { listing } from "./test-helpers";

const product = (id: string, name: string, extra: Partial<ProductForMatch> = {}): ProductForMatch => ({
  id,
  name,
  brand: null,
  concentration: null,
  sizeMl: null,
  label: name,
  ...extra,
});

describe("words and readPresentation", () => {
  it("drops accents, case and punctuation", () => {
    expect(words("Ángel Nova — Eau de Parfum, 50ml")).toEqual(["angel", "nova", "eau", "de", "parfum", "50ml"]);
  });

  it("reads concentration and size from a title", () => {
    expect(readPresentation("Agua Z Eau De Toilette 100 Ml")).toEqual({ concentration: "edt", sizeMl: 100 });
    expect(readPresentation("Perfume Y EDP 50ml")).toEqual({ concentration: "edp", sizeMl: 50 });
    expect(readPresentation("Colonia Infantil 250 ml")).toEqual({ concentration: "cologne", sizeMl: 250 });
    expect(readPresentation("Perfume sin datos")).toEqual({ concentration: null, sizeMl: null });
  });
});

describe("suggestByName", () => {
  it("suggests the product whose name is in the title (spec: Matching name)", () => {
    const l = listing({ itemId: "MLA1", title: "Perfume Y Eau De Parfum 50 Ml" });
    const suggestions = suggestByName([l], [product("p1", "Perfume Y", { concentration: "edp", sizeMl: 50 }), product("p2", "Agua Z")]);
    expect(suggestions.get("MLA1")?.id).toBe("p1");
  });

  it("tells two sizes apart by the ml in the title (spec: Size tells two presentations apart)", () => {
    const l = listing({ itemId: "MLA1", title: "Perfume Y Eau De Parfum 100 Ml" });
    const suggestions = suggestByName([l], [product("p50", "Perfume Y", { sizeMl: 50 }), product("p100", "Perfume Y", { sizeMl: 100 })]);
    expect(suggestions.get("MLA1")?.id).toBe("p100");
  });

  it("suggests nothing when no name fits (spec: No match)", () => {
    expect(suggestByName([listing({ itemId: "MLA1", title: "Otro Perfume 30 Ml" })], [product("p1", "Agua Z")]).size).toBe(0);
  });

  it("suggests nothing when two fit equally well (spec: Ambiguous match)", () => {
    const l = listing({ itemId: "MLA1", title: "Perfume Y Eau De Parfum" });
    expect(suggestByName([l], [product("a", "Perfume Y", { sizeMl: 50 }), product("b", "Perfume Y", { sizeMl: 100 })]).size).toBe(0);
  });

  it("never suggests a product already linked (spec: Product already linked)", () => {
    const linked = listing({ itemId: "A", title: "Perfume Y 50 Ml", productId: "p1" });
    const other = listing({ itemId: "B", title: "Perfume Y 50 Ml" });
    expect(suggestByName([linked, other], [product("p1", "Perfume Y")]).has("B")).toBe(false);
  });

  it("prefers the more specific name and a matching brand", () => {
    const l = listing({ itemId: "MLA1", title: "Marca X Perfume Y Intense 50 Ml" });
    expect(suggestByName([l], [product("plain", "Perfume Y"), product("intense", "Perfume Y Intense")]).get("MLA1")?.id).toBe("intense");
    const branded = suggestByName([l], [product("a", "Perfume Y", { brand: "Marca X" }), product("b", "Perfume Y", { brand: "Otra" })]);
    expect(branded.get("MLA1")?.id).toBe("a");
  });

  it("skips listings with variations", () => {
    expect(suggestByName([listing({ itemId: "V", title: "Perfume Y", hasVariations: true })], [product("p1", "Perfume Y")]).size).toBe(0);
  });
});
