import { describe, expect, it } from "vitest";
import { FixedClock } from "@/shared/kernel/clock";
import type { PkceSource } from "../../domain/ports";
import { listing } from "../../domain/test-helpers";
import { FakeMercadoLibre } from "../../testing/fake-mercadolibre";
import { InMemoryMarketplace } from "../../testing/in-memory";
import { OWNER } from "../../testing/world";
import { DisconnectAccount } from "../disconnect-account/use-case";
import { CompleteConnection, StartConnection } from "./use-case";

const pkce: PkceSource = { create: () => ({ state: "STATE-123456", codeVerifier: "VERIFIER", codeChallenge: "CHALLENGE" }) };

function setup() {
  const store = new InMemoryMarketplace();
  const meli = new FakeMercadoLibre();
  const deps = { unit: store, clock: new FixedClock(new Date("2026-12-13T15:00:00Z")), ownerId: OWNER, auth: meli };
  const start = () => new StartConnection({ auth: meli, pkce }).execute();
  const callback = (url: string, expected = { state: "STATE-123456", codeVerifier: "VERIFIER", ownerId: OWNER as string }) => {
    const params = new URL(url).searchParams;
    return new CompleteConnection(deps).execute({ code: params.get("code"), error: params.get("error"), state: params.get("state"), expected });
  };
  return { store, meli, deps, start, callback };
}

describe("connecting Mercado Libre", () => {
  it("stores the seller after authorization (spec: Successful connection)", async () => {
    const { store, start, callback } = setup();
    const result = await callback(start().url);
    expect(result).toMatchObject({ ok: true, value: { sellerId: "123456", nickname: "PERFUMES.AMIR", status: "connected" } });
    expect(store.state.account?.tokens.accessToken).toMatch(/^access-/);
  });

  it("stores nothing when the owner denies access (spec: Authorization refused)", async () => {
    const { store, callback } = setup();
    expect(await callback("https://localhost:3000/api/meli/callback?error=access_denied&state=STATE-123456")).toEqual({
      ok: false,
      error: { kind: "denied" },
    });
    expect(store.state.account).toBeNull();
  });

  it("rejects a callback with a state AMIR did not issue, or for another owner (spec: Forged or stale callback)", async () => {
    const { store, start, callback } = setup();
    const { url } = start();
    const forged = url.replace("STATE-123456", "OTHER");
    expect(await callback(forged)).toEqual({ ok: false, error: { kind: "bad-state" } });
    expect(await callback(url, { state: "STATE-123456", codeVerifier: "VERIFIER", ownerId: "someone-else" })).toEqual({
      ok: false,
      error: { kind: "bad-state" },
    });
    expect(await new CompleteConnection(setup().deps).execute({ code: "x", error: null, state: "STATE-123456", expected: null })).toEqual({
      ok: false,
      error: { kind: "bad-state" },
    });
    expect(store.state.account).toBeNull();
  });

  it("keeps the current account when another seller connects (spec: One account per owner)", async () => {
    const { meli, start, callback } = setup();
    await callback(start().url);
    meli.seller = { sellerId: "999", nickname: "OTRA" };
    expect(await callback(start().url)).toEqual({ ok: false, error: { kind: "other-account-connected", nickname: "PERFUMES.AMIR" } });
  });

  it("keeps links and history when the same seller reconnects (spec: Reconnecting)", async () => {
    const { store, start, callback } = setup();
    await callback(start().url);
    store.state.account!.status = "needs_reauth";
    store.state.listings.set("MLA1", listing({ itemId: "MLA1", productId: "p1" }));
    expect(await callback(start().url)).toMatchObject({ ok: true, value: { status: "connected" } });
    expect(store.state.listings.get("MLA1")?.productId).toBe("p1");
  });

  it("deletes the tokens and keeps the rest on disconnect (spec: Disconnecting)", async () => {
    const { store, deps, start, callback } = setup();
    await callback(start().url);
    store.state.listings.set("MLA1", listing({ itemId: "MLA1", productId: "p1" }));
    await new DisconnectAccount(deps).execute();
    expect(store.state.account).toBeNull();
    expect(store.state.listings.size).toBe(1);
  });
});
