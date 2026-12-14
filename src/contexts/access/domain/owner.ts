import type { OwnerId } from "@/shared/kernel/owner";

/** Who is signed in. */
export interface Owner {
  id: OwnerId;
  email: string;
}
