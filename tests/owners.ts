import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { asOwner, type Db, getDb } from "@/server/db";

/** A test owner: an `auth.users` row, and a way to run work as them through the app's `asOwner`. */
export interface TestOwner {
  id: string;
  run<T>(work: (tx: Db) => Promise<T>): Promise<T>;
}

export async function asTestOwner(id: string = randomUUID()): Promise<TestOwner> {
  await getDb().execute(sql`insert into auth.users (id, email) values (${id}, ${`${id}@test.local`}) on conflict do nothing`);
  return { id, run: (work) => asOwner(id, work) };
}
