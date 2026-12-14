import { loadEnvFile } from "node:process";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client, Pool } from "pg";

/**
 * Brings the test database up to date before integration tests run. It lives in the local
 * Supabase Postgres, next to the dev database, so tests never wipe dev data. It gets a minimal
 * `auth` schema shaped like Supabase's (`auth.users`, `auth.uid()`). The roles `authenticated`
 * and `anon` are cluster-wide and already exist.
 */
export default async function setup(): Promise<void> {
  try {
    loadEnvFile(".env");
  } catch {
    // No .env: rely on the environment.
  }
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL is required for integration tests");

  await createDatabaseIfMissing(url);

  const pool = new Pool({ connectionString: url });
  try {
    await pool.query(AUTH_STUB);
    await migrate(drizzle(pool), { migrationsFolder: "db/migrations" });
  } finally {
    await pool.end();
  }
}

async function createDatabaseIfMissing(url: string): Promise<void> {
  const target = new URL(url);
  const name = target.pathname.slice(1);
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`Unexpected test database name: "${name}"`);
  const admin = new URL(url);
  admin.pathname = "/postgres";
  const client = new Client({ connectionString: admin.toString() });
  await client.connect();
  try {
    const found = await client.query("select 1 from pg_database where datname = $1", [name]);
    if (found.rowCount === 0) await client.query(`create database ${name}`);
  } finally {
    await client.end();
  }
}

/** What the app needs of Supabase's `auth` schema, as Supabase defines it. */
const AUTH_STUB = `
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key, email text);
create or replace function auth.uid() returns uuid language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;
grant usage on schema auth to authenticated, anon;
grant execute on function auth.uid() to authenticated, anon;
`;
