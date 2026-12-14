import { describe, expect, it } from "vitest";
import { HOME_PATH, safeReturnPath } from "./return-path";

describe("safeReturnPath", () => {
  it("returns to a page on this site, with its query", () => {
    expect(safeReturnPath("/inventario/abc?tab=historial")).toBe("/inventario/abc?tab=historial");
  });

  it("goes home when nothing was asked for", () => {
    expect(safeReturnPath(null)).toBe(HOME_PATH);
    expect(safeReturnPath("")).toBe(HOME_PATH);
  });

  it("never leaves the site", () => {
    for (const raw of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "/a\nb"]) {
      expect(safeReturnPath(raw)).toBe(HOME_PATH);
    }
  });

  it("does not loop back to the sign-in page", () => {
    expect(safeReturnPath("/ingresar?volver=/x")).toBe(HOME_PATH);
  });
});
