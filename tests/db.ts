import { readdirSync } from "node:fs";
import { sql } from "drizzle-orm";
import { getDb } from "@/server/db";

/** The app's PostgreSQL schemas: one per context, named after its folder. Never Supabase's own. */
const APP_SCHEMAS = readdirSync("src/contexts", { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

/** Empties every table of the app's schemas, between integration tests. */
export async function resetDatabase(): Promise<void> {
  if (APP_SCHEMAS.length === 0) return;
  const db = getDb();
  const result = await db.execute<{ name: string }>(sql`
    select format('%I.%I', schemaname, tablename) as name
    from pg_tables where schemaname in (${sql.join(APP_SCHEMAS.map((s) => sql`${s}`), sql`, `)})`);
  if (result.rows.length === 0) return;
  const tables = result.rows.map((row) => row.name).join(", ");
  await db.execute(sql.raw(`truncate ${tables} cascade`));
}
