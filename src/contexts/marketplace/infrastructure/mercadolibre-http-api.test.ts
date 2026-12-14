import { describe, expect, it } from "vitest";
import { FixedClock } from "@/shared/kernel/clock";
import { ok } from "@/shared/kernel/result";
import itemCustom from "../testing/fixtures/item-custom-field.json";
import itemSku from "../testing/fixtures/item-seller-sku.json";
import orderPaid from "../testing/fixtures/order-paid.json";
import { MercadoLibreHttpApi, toRemoteListing } from "./mercadolibre-http-api";
import { MercadoLibreOAuth } from "./mercadolibre-oauth";

type Route = { method?: string; match: RegExp; status?: number; body: unknown };

/** A fetch that answers from a table, and remembers what it was asked. */
function fakeFetch(routes: Route[]) {
  const calls: { method: string; url: string; body?: string; auth?: string }[] = [];
  const fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const headers = new Headers(init?.headers);
    calls.push({ method, url, body: init?.body ? String(init.body) : undefined, auth: headers.get("Authorization") ?? undefined });
    const route = routes.find((r) => (r.method ?? "GET") === method && r.match.test(url));
    if (!route) return new Response(JSON.stringify({ message: "not found" }), { status: 404 });
    return new Response(JSON.stringify(route.body), { status: route.status ?? 200 });
  }) as typeof globalThis.fetch;
  return { fetch, calls };
}

const noSleep = async () => undefined;
const token = async () => ok({ accessToken: "APP_USR-1", sellerId: "123" });

describe("toRemoteListing", () => {
  it("takes the SKU from SELLER_SKU and the first secure picture", () => {
    expect(toRemoteListing(itemSku)).toMatchObject({
      itemId: "MLA1500000001",
      sku: "XY-EDP-50",
      pictureUrl: "https://http2.mlstatic.com/D_NQ_NP_123-F.jpg",
      hasVariations: false,
    });
  });

  it("falls back to seller_custom_field and to the thumbnail over https", () => {
    expect(toRemoteListing(itemCustom)).toMatchObject({
      sku: "ZZ-EDT-100",
      pictureUrl: "https://http2.mlstatic.com/D_789-I.jpg",
      status: "paused",
      subStatus: ["out_of_stock"],
    });
  });

  it("notices variations", () => {
    expect(toRemoteListing({ ...itemSku, variations: [{ id: 1 }] }).hasVariations).toBe(true);
  });
});

describe("MercadoLibreHttpApi", () => {
  it("scans the seller's item ids and reads them in bulk, leaving closed ones out", async () => {
    const { fetch, calls } = fakeFetch([
      { match: /items\/search\?search_type=scan&limit=100$/, body: { results: ["MLA1500000001", "MLA1500000002", "MLA9"], scroll_id: "s1" } },
      { match: /items\/search\?.*scroll_id=s1/, body: { results: [], scroll_id: null } },
      {
        match: /items\/bulk\?ids=MLA1500000001,MLA1500000002,MLA9$/,
        body: [
          { status_code: 200, body: itemSku },
          { status_code: 200, body: itemCustom },
          { status_code: 200, body: { ...itemSku, id: "MLA9", status: "closed" } },
        ],
      },
    ]);
    const listings = await new MercadoLibreHttpApi({ fetch, sleep: noSleep, token }).listings();
    expect(listings.ok && listings.value.map((l) => l.itemId)).toEqual(["MLA1500000001", "MLA1500000002"]);
    expect(calls.every((c) => c.auth === "Bearer APP_USR-1")).toBe(true);
  });

  it("sets only the available quantity", async () => {
    const { fetch, calls } = fakeFetch([{ method: "PUT", match: /items\/MLA1$/, body: { id: "MLA1" } }]);
    expect(await new MercadoLibreHttpApi({ fetch, sleep: noSleep, token }).setQuantity("MLA1", 1)).toEqual({ ok: true, value: undefined });
    expect(calls[0]).toMatchObject({ method: "PUT", body: '{"available_quantity":1}' });
  });

  it("returns Mercado Libre's message when it refuses a change", async () => {
    const { fetch } = fakeFetch([
      { method: "PUT", match: /items\/MLA1$/, status: 400, body: { message: "Validation error", error: "validation_error", cause: [{ message: "Item is closed" }] } },
    ]);
    expect(await new MercadoLibreHttpApi({ fetch, sleep: noSleep, token }).setQuantity("MLA1", 1)).toEqual({
      ok: false,
      error: { kind: "rejected", message: "Validation error — Item is closed" },
    });
  });

  it("retries a 429, then gives up as rate-limited", async () => {
    const { fetch, calls } = fakeFetch([{ match: /orders\/1$/, status: 429, body: { message: "local_rate_limited" } }]);
    expect(await new MercadoLibreHttpApi({ fetch, sleep: noSleep, token }).order("1")).toEqual({ ok: false, error: { kind: "rate-limited" } });
    expect(calls).toHaveLength(4);
  });

  it("reads orders updated since a moment, page by page", async () => {
    const { fetch, calls } = fakeFetch([
      { match: /orders\/search\?.*offset=0/, body: { results: [orderPaid], paging: { total: 51 } } },
      { match: /orders\/search\?.*offset=50/, body: { results: [{ ...orderPaid, id: 7 }], paging: { total: 51 } } },
    ]);
    const orders = await new MercadoLibreHttpApi({ fetch, sleep: noSleep, token }).ordersUpdatedSince(new Date("2026-12-13T14:00:00Z"));
    expect(orders).toEqual({
      ok: true,
      value: [
        {
          orderId: "2000003508419013",
          status: "paid",
          items: [{ itemId: "MLA1500000001", variationId: null, quantity: 1 }],
          closedAt: new Date("2026-12-13T15:01:44Z"),
        },
        expect.objectContaining({ orderId: "7" }),
      ],
    });
    expect(decodeURIComponent(calls[0].url)).toContain("seller=123&order.date_last_updated.from=2026-12-13T14:00:00.000-00:00&sort=date_desc");
  });

  it("asks to reconnect on a 401", async () => {
    const { fetch } = fakeFetch([{ match: /items\/MLA1$/, status: 401, body: { message: "invalid_token" } }]);
    expect(await new MercadoLibreHttpApi({ fetch, sleep: noSleep, token }).listing("MLA1")).toEqual({ ok: false, error: { kind: "needs-reauth" } });
  });
});

describe("MercadoLibreOAuth", () => {
  const clock = new FixedClock(new Date("2026-12-13T15:00:00Z"));
  const oauth = (fetch: typeof globalThis.fetch) =>
    new MercadoLibreOAuth({ fetch, sleep: noSleep, clock, clientId: "APP", clientSecret: "SECRET", redirectUri: "https://localhost:3000/api/meli/callback" });

  it("sends the user to Mercado Libre Argentina with state and PKCE", () => {
    const url = new URL(oauth(fakeFetch([]).fetch).authorizeUrl({ state: "st", codeChallenge: "ch" }));
    expect(url.origin + url.pathname).toBe("https://auth.mercadolibre.com.ar/authorization");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      response_type: "code",
      client_id: "APP",
      redirect_uri: "https://localhost:3000/api/meli/callback",
      state: "st",
      code_challenge: "ch",
      code_challenge_method: "S256",
    });
  });

  it("exchanges the code with the verifier, dating the expiry from expires_in", async () => {
    const { fetch, calls } = fakeFetch([
      { method: "POST", match: /oauth\/token$/, body: { access_token: "A", refresh_token: "R", expires_in: 21600 } },
    ]);
    expect(await oauth(fetch).exchange("CODE", "VERIFIER")).toEqual({
      ok: true,
      value: { accessToken: "A", refreshToken: "R", expiresAt: new Date("2026-12-13T21:00:00Z") },
    });
    expect(Object.fromEntries(new URLSearchParams(calls[0].body))).toMatchObject({
      grant_type: "authorization_code",
      code: "CODE",
      code_verifier: "VERIFIER",
      client_secret: "SECRET",
    });
  });

  it("turns invalid_grant into needs-reauth", async () => {
    const { fetch } = fakeFetch([{ method: "POST", match: /oauth\/token$/, status: 400, body: { error: "invalid_grant", message: "invalid_grant" } }]);
    expect(await oauth(fetch).refresh("used")).toEqual({ ok: false, error: { kind: "needs-reauth" } });
  });
});
