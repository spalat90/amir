import { sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { inventoryRepositories } from "@/contexts/inventory/infrastructure/drizzle-repositories";
import { remoteListing } from "@/contexts/marketplace/domain/test-helpers";
import { marketplaceRepositories } from "@/contexts/marketplace/infrastructure/repositories";
import { TokenCipher } from "@/contexts/marketplace/infrastructure/token-cipher";
import { DrizzleAccountDirectory } from "@/server/account-directory";
import { closeDb, type Db } from "@/server/db";
import { ownerId } from "@/shared/kernel/owner";
import { resetDatabase } from "./db";
import { asTestOwner, type TestOwner } from "./owners";

const NOW = new Date("2026-12-13T18:00:00Z");
const cipher = new TokenCipher(Buffer.alloc(32, 9).toString("base64"));
const repos = (tx: Db) => marketplaceRepositories(tx, cipher, inventoryRepositories);
const tokens = { accessToken: "APP_USR-access", refreshToken: "TG-refresh", expiresAt: new Date("2026-12-13T21:00:00Z") };

const connect = (owner: TestOwner, sellerId: string, nickname = "SELLER") =>
  owner.run((tx) => repos(tx).accounts.connect({ ownerId: ownerId(owner.id), sellerId, nickname, tokens }, NOW));

const entry = (orderId: string, itemId = "MLA1") => ({
  orderId,
  itemId,
  quantity: 1,
  status: "applied" as const,
  flagReason: null,
  productId: null,
  paidAt: NOW,
});

beforeEach(resetDatabase);
afterAll(closeDb);

describe("marketplace repositories", () => {
  it("keeps one account per owner (spec: One account per owner)", async () => {
    const owner = await asTestOwner();
    expect((await connect(owner, "111")).ok).toBe(true);
    expect(await connect(owner, "222")).toEqual({ ok: false, error: { kind: "other-account-connected", nickname: "SELLER" } });
    // Reconnecting the same seller keeps the account.
    expect((await connect(owner, "111", "RENAMED")).ok).toBe(true);
    expect(await owner.run((tx) => repos(tx).accounts.current())).toMatchObject({ sellerId: "111", nickname: "RENAMED", status: "connected" });
  });

  it("refuses a seller another owner connected", async () => {
    const a = await asTestOwner();
    const b = await asTestOwner();
    await connect(a, "111");
    expect(await connect(b, "111")).toEqual({ ok: false, error: { kind: "seller-taken" } });
  });

  it("stores the tokens encrypted", async () => {
    const owner = await asTestOwner();
    await connect(owner, "111");
    const raw = await owner.run(async (tx) => (await tx.execute<{ a: string }>(sql`select access_token_enc as a from marketplace.meli_accounts`)).rows[0].a);
    expect(raw).not.toContain("APP_USR");
    expect(cipher.decrypt(raw)).toBe("APP_USR-access");
  });

  it("claims an order line once", async () => {
    const owner = await asTestOwner();
    const claims = await owner.run(async (tx) => {
      const orders = repos(tx).orders;
      return [await orders.claim(entry("9"), NOW), await orders.claim(entry("9"), NOW), await orders.claim(entry("9", "MLA2"), NOW)];
    });
    expect(claims).toEqual([true, false, true]);
  });

  it("keeps listings and orders apart between owners", async () => {
    const a = await asTestOwner();
    const b = await asTestOwner();
    await a.run(async (tx) => {
      await repos(tx).listings.upsert([remoteListing({ itemId: "MLA1" })], NOW);
      await repos(tx).orders.claim(entry("9"), NOW);
    });
    // B can hold the same item id and order id without clashing, and sees nothing of A's.
    await b.run((tx) => repos(tx).listings.upsert([remoteListing({ itemId: "MLA1", title: "de B" })], NOW));
    const seenByB = await b.run(async (tx) => ({ listings: await repos(tx).listings.all(), order: await repos(tx).orders.status("9") }));
    expect(seenByB.listings.map((l) => l.title)).toEqual(["de B"]);
    expect(seenByB.order).toBeNull();
  });

  it("re-imports without duplicates, keeping the link", async () => {
    const owner = await asTestOwner();
    await owner.run(async (tx) => {
      const listings = repos(tx).listings;
      await listings.upsert([remoteListing({ itemId: "MLA1", title: "Viejo" })], NOW);
      await listings.link("MLA1", "11111111-1111-4111-8111-111111111111");
      await listings.upsert([remoteListing({ itemId: "MLA1", title: "Nuevo" })], NOW);
    });
    const all = await owner.run((tx) => repos(tx).listings.all());
    expect(all).toMatchObject([{ itemId: "MLA1", title: "Nuevo", productId: "11111111-1111-4111-8111-111111111111" }]);
  });

  it("links a product to one listing only", async () => {
    const owner = await asTestOwner();
    const product = "11111111-1111-4111-8111-111111111111";
    const results = await owner.run(async (tx) => {
      const listings = repos(tx).listings;
      await listings.upsert([remoteListing({ itemId: "MLA1" }), remoteListing({ itemId: "MLA2" })], NOW);
      return [await listings.link("MLA1", product), await listings.link("MLA2", product)];
    });
    expect(results).toEqual([{ ok: true, value: undefined }, { ok: false, error: { kind: "already-linked" } }]);
  });

  it("finds the owner of a seller and the connected owners, without a session", async () => {
    const owner = await asTestOwner();
    await connect(owner, "777");
    const directory = new DrizzleAccountDirectory();
    expect(await directory.ownerOfSeller("777")).toBe(owner.id);
    expect(await directory.ownerOfSeller("000")).toBeNull();
    expect(await directory.connectedOwners()).toEqual([owner.id]);
  });
});
