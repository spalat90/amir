import { sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb } from "@/server/db";
import { asTestOwner } from "./owners";

afterAll(closeDb);

describe("asOwner", () => {
  it("runs as the authenticated role, with auth.uid() the owner", async () => {
    const owner = await asTestOwner();
    const row = await owner.run(async (tx) => {
      const result = await tx.execute<{ uid: string; role: string }>(sql`select auth.uid() as uid, current_user as role`);
      return result.rows[0];
    });
    expect(row).toEqual({ uid: owner.id, role: "authenticated" });
  });

  it("leaves no owner behind once the transaction ends", async () => {
    const owner = await asTestOwner();
    await owner.run(async () => undefined);
    const { getDb } = await import("@/server/db");
    const result = await getDb().execute<{ uid: string | null; role: string }>(sql`select auth.uid() as uid, current_user as role`);
    expect(result.rows[0]).toEqual({ uid: null, role: "postgres" });
  });
});
