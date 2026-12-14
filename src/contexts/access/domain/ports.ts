import type { Result } from "@/shared/kernel/result";
import type { Owner } from "./owner";

export type SignInFailure = { kind: "invalid-credentials" } | { kind: "unavailable"; detail: string };

/** Port: the identity provider holding the session in this request's cookies. */
export interface Auth {
  signIn(email: string, password: string): Promise<Result<void, SignInFailure>>;
  signOut(): Promise<void>;
  /** The verified owner of this request's session, or null without a valid one. */
  currentOwner(): Promise<Owner | null>;
}
