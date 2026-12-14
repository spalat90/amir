import { describe, expect, it } from "vitest";
import { loadConfig } from "./config";

const BASE = {
  DATABASE_URL: "postgres://x",
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
};
const KEY = Buffer.alloc(32, 7).toString("base64");
const MELI = {
  MELI_CLIENT_ID: "123",
  MELI_CLIENT_SECRET: "secret",
  MELI_REDIRECT_URI: "https://localhost:3000/api/meli/callback",
  TOKEN_ENCRYPTION_KEY: KEY,
};

describe("loadConfig", () => {
  it("reads the database and the Supabase project, with Mercado Libre off", () => {
    expect(loadConfig(BASE)).toMatchObject({
      databaseUrl: "postgres://x",
      supabaseUrl: "http://127.0.0.1:54321",
      supabasePublishableKey: "sb_publishable_x",
      meli: null,
      meliFake: false,
    });
  });

  it("fails fast naming each missing variable", () => {
    expect(() => loadConfig({})).toThrow(
      /DATABASE_URL is required.*NEXT_PUBLIC_SUPABASE_URL is required.*NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is required/,
    );
  });

  it("treats a blank value as unset", () => {
    expect(() => loadConfig({ ...BASE, DATABASE_URL: "  " })).toThrow("DATABASE_URL is required");
  });

  it("refuses a Supabase URL that is not a URL", () => {
    expect(() => loadConfig({ ...BASE, NEXT_PUBLIC_SUPABASE_URL: "localhost" })).toThrow("must be a URL");
  });

  it("turns Mercado Libre on with all four values", () => {
    expect(loadConfig({ ...BASE, ...MELI }).meli).toEqual({
      clientId: "123",
      clientSecret: "secret",
      redirectUri: "https://localhost:3000/api/meli/callback",
      tokenKey: KEY,
    });
  });

  it("refuses Mercado Libre half configured, naming what is missing", () => {
    expect(() => loadConfig({ ...BASE, MELI_CLIENT_ID: "123" })).toThrow(
      "set MELI_CLIENT_SECRET, MELI_REDIRECT_URI, TOKEN_ENCRYPTION_KEY too",
    );
  });

  it("refuses a malformed encryption key", () => {
    expect(() => loadConfig({ ...BASE, ...MELI, TOKEN_ENCRYPTION_KEY: Buffer.alloc(16).toString("base64") })).toThrow("must be 32 bytes");
    expect(() => loadConfig({ ...BASE, ...MELI, TOKEN_ENCRYPTION_KEY: "not base64!" })).toThrow("must be base64");
  });

  it("requires an https redirect URI", () => {
    expect(() => loadConfig({ ...BASE, ...MELI, MELI_REDIRECT_URI: "http://localhost:3000/cb" })).toThrow("must use https");
  });

  it("runs a fake Mercado Libre in development with only the key", () => {
    const config = loadConfig({ ...BASE, MELI_FAKE: "1", TOKEN_ENCRYPTION_KEY: KEY });
    expect(config.meliFake).toBe(true);
    expect(config.meli).toMatchObject({ clientId: "fake", tokenKey: KEY });
    expect(() => loadConfig({ ...BASE, MELI_FAKE: "1", TOKEN_ENCRYPTION_KEY: KEY, NODE_ENV: "production" })).toThrow("development only");
  });

  it("wants a long cron secret", () => {
    expect(() => loadConfig({ ...BASE, CRON_SECRET: "short" })).toThrow("at least 16");
  });
});
