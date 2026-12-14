import type { Id } from "./ids";

/** The signed-in user who owns the data: a Supabase Auth user id. */
export type OwnerId = Id<"Owner">;

export function ownerId(value: string): OwnerId {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    throw new Error(`Not an owner id: "${value}"`);
  }
  return value.toLowerCase() as OwnerId;
}
