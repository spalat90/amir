import { describe, expect, it } from "vitest";
import { TokenCipher } from "./token-cipher";

const cipher = new TokenCipher(Buffer.alloc(32, 3).toString("base64"));

describe("TokenCipher", () => {
  it("round-trips, with a fresh IV each time", () => {
    const a = cipher.encrypt("APP_USR-123");
    expect(cipher.decrypt(a)).toBe("APP_USR-123");
    expect(cipher.encrypt("APP_USR-123")).not.toBe(a);
    expect(a).not.toContain("APP_USR");
  });

  it("rejects a tampered value", () => {
    const [iv, data, tag] = cipher.encrypt("secret").split(".");
    const flipped = Buffer.from(data, "base64url");
    flipped[0] ^= 1;
    expect(() => cipher.decrypt([iv, flipped.toString("base64url"), tag].join("."))).toThrow();
  });

  it("rejects another key's value", () => {
    const other = new TokenCipher(Buffer.alloc(32, 4).toString("base64"));
    expect(() => cipher.decrypt(other.encrypt("secret"))).toThrow();
  });
});
