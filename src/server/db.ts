import "server-only";
import { type ExtractTablesWithRelations, sql } from "drizzle-orm";
import { drizzle, type NodePgQueryResultHKT } from "drizzle-orm/node-postgres";
import type { PgDatabase } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import { getConfig } from "./config";

/** The database or a transaction on it: adapters accept either. */
export type Db = PgDatabase<NodePgQueryResultHKT, Record<string, never>, ExtractTablesWithRelations<Record<string, never>>>;

let pool: Pool | undefined;
let db: Db | undefined;

/**
 * The privileged connection: it bypasses RLS. Only for migrations, tests and scripts;
 * request-scoped work goes through `asOwner`. ESLint keeps it out of src/contexts/.
 */
export function getDb(): Db {
  if (!db) {
    // Small pool: on Vercel each function instance holds its own, behind Supabase's pooler.
    pool = new Pool({ connectionString: getConfig().databaseUrl, max: 3 });
    db = drizzle(pool);
  }
  return db;
}

/**
 * Runs `work` in one transaction as the signed-in owner: the claims make `auth.uid()` return
 * `ownerId`, and the `authenticated` role makes RLS apply. Both settings end with the
 * transaction, so they are safe on a transaction pooler.
 */
export function asOwner<T>(ownerId: string, work: (tx: Db) => Promise<T>, database: Db = getDb()): Promise<T> {
  const claims = JSON.stringify({ sub: ownerId, role: "authenticated" });
  return database.transaction(async (tx) => {
    await tx.execute(sql`select set_config('request.jwt.claims', ${claims}, true)`);
    await tx.execute(sql`set local role authenticated`);
    return work(tx);
  });
}

/** Closes the pool (tests and scripts). */
export async function closeDb(): Promise<void> {
  await pool?.end();
  pool = undefined;
  db = undefined;
}
