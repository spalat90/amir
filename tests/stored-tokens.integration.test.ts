import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { inventoryRepositories } from "@/contexts/inventory/infrastructure/drizzle-repositories";
import type { TokenSet } from "@/contexts/marketplace/domain/account";
import type { MeliError } from "@/contexts/marketplace/domain/ports";
import { marketplaceRepositories } from "@/contexts/marketplace/infrastructure/repositories";
import { StoredTokens } from "@/contexts/marketplace/infrastructure/stored-tokens";
import { TokenCipher } from "@/contexts/marketplace/infrastructure/token-cipher";
import { closeDb } from "@/server/db";
import { FixedClock } from "@/shared/kernel/clock";
import { ownerId } from "@/shared/kernel/owner";
import { err, ok, type Result } from "@/shared/kernel/result";
import { resetDatabase } from "./db";
import { asTestOwner } from "./owners";

const clock = new FixedClock(new Date("2026-12-13T18:00:00Z"));
const cipher = new TokenCipher(Buffer.alloc(32, 5).toString("base64"));

/** Mercado Libre's refresh: each refresh token works once and yields the next one. */
function singleUseRefresh() {
  let current = "R0";
  let n = 0;
  const calls: string[] = [];
  const refresh = async (token: string): Promise<Result<TokenSet, MeliError>> => {
    calls.push(token);
    await new Promise((resolve) => setTimeout(resolve, 100)); // a slow round trip, so calls overlap
    if (token !== current) return err({ kind: "needs-reauth" });
    n++;
    current = `R${n}`;
    return ok({ accessToken: `A${n}`, refreshToken: current, expiresAt: new Date("2026-12-13T21:00:00Z") });
  };
  return { refresh, calls };
}

beforeEach(resetDatabase);
afterAll(closeDb);

describe("StoredTokens", () => {
  it("refreshes a stale token once when two syncs need it at the same time (spec: Expired access token)", async () => {
    const owner = await asTestOwner();
    await owner.run((tx) =>
      marketplaceRepositories(tx, cipher, inventoryRepositories).accounts.connect(
        { ownerId: ownerId(owner.id), sellerId: "123", nickname: "S", tokens: { accessToken: "A0", refreshToken: "R0", expiresAt: new Date("2026-12-13T17:00:00Z") } },
        clock.now(),
      ),
    );
    const { refresh, calls } = singleUseRefresh();
    const tokens = new StoredTokens({ runAsOwner: (work) => owner.run(work), cipher, refresh, clock });

    const [a, b] = await Promise.all([tokens.accessToken(), tokens.accessToken()]);

    expect(calls).toEqual(["R0"]);
    expect(a).toEqual({ ok: true, value: { accessToken: "A1", sellerId: "123" } });
    expect(b).toEqual({ ok: true, value: { accessToken: "A1", sellerId: "123" } });
    expect(await owner.run((tx) => marketplaceRepositories(tx, cipher, inventoryRepositories).accounts.current())).toMatchObject({ status: "connected" });
  });

  it("marks the account for reconnection when the refresh is refused (spec: Revoked access)", async () => {
    const owner = await asTestOwner();
    await owner.run((tx) =>
      marketplaceRepositories(tx, cipher, inventoryRepositories).accounts.connect(
        { ownerId: ownerId(owner.id), sellerId: "123", nickname: "S", tokens: { accessToken: "A0", refreshToken: "REVOKED", expiresAt: new Date("2026-12-13T17:00:00Z") } },
        clock.now(),
      ),
    );
    const tokens = new StoredTokens({ runAsOwner: (work) => owner.run(work), cipher, refresh: singleUseRefresh().refresh, clock });

    expect(await tokens.accessToken()).toEqual({ ok: false, error: { kind: "needs-reauth" } });
    expect(await owner.run((tx) => marketplaceRepositories(tx, cipher, inventoryRepositories).accounts.current())).toMatchObject({ status: "needs_reauth" });
    // And it stops asking Mercado Libre.
    expect(await tokens.accessToken()).toEqual({ ok: false, error: { kind: "needs-reauth" } });
  });
});
