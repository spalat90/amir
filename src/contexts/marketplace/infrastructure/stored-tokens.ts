import "server-only";
import { sql } from "drizzle-orm";
import type { Db } from "@/server/db";
import type { Clock } from "@/shared/kernel/clock";
import { err, ok, type Result } from "@/shared/kernel/result";
import { isStale, type TokenSet } from "../domain/account";
import type { MeliError } from "../domain/ports";
import type { TokenCipher } from "./token-cipher";

/** A way to run work as the account's owner, in one owner-scoped transaction (from the composition root). */
export type RunAsOwner = <T>(work: (db: Db) => Promise<T>) => Promise<T>;

/**
 * The account's access token, refreshed when stale. The refresh happens under a lock on the account
 * row and the new pair is stored before the transaction commits, so two syncs never spend the same
 * single-use refresh token.
 */
export class StoredTokens {
  constructor(
    private readonly deps: {
      runAsOwner: RunAsOwner;
      cipher: TokenCipher;
      refresh: (refreshToken: string) => Promise<Result<TokenSet, MeliError>>;
      clock: Clock;
    },
  ) {}

  accessToken(): Promise<Result<{ accessToken: string; sellerId: string }, MeliError>> {
    return this.deps.runAsOwner(async (db) => {
      const result = await db.execute<{ seller_id: string; access: string; refresh: string; expires_at: Date | string; status: string }>(sql`
        select seller_id, access_token_enc as access, refresh_token_enc as refresh, expires_at, status
        from marketplace.meli_accounts for update`);
      const row = result.rows[0];
      if (!row || row.status !== "connected") return err({ kind: "needs-reauth" } as MeliError);

      const { cipher, clock } = this.deps;
      if (!isStale(new Date(row.expires_at), clock.now())) return ok({ accessToken: cipher.decrypt(row.access), sellerId: row.seller_id });

      const fresh = await this.deps.refresh(cipher.decrypt(row.refresh));
      if (!fresh.ok) {
        if (fresh.error.kind === "needs-reauth") await db.execute(sql`update marketplace.meli_accounts set status = 'needs_reauth'`);
        return fresh;
      }
      await db.execute(sql`
        update marketplace.meli_accounts
        set access_token_enc = ${cipher.encrypt(fresh.value.accessToken)},
            refresh_token_enc = ${cipher.encrypt(fresh.value.refreshToken)},
            expires_at = ${fresh.value.expiresAt.toISOString()}`);
      return ok({ accessToken: fresh.value.accessToken, sellerId: row.seller_id });
    });
  }
}
