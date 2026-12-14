import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ownerId } from "@/shared/kernel/owner";
import { err, ok, type Result } from "@/shared/kernel/result";
import type { Owner } from "../domain/owner";
import type { Auth, SignInFailure } from "../domain/ports";

/** Supabase Auth, email and password, with the session in this request's cookies. */
export class SupabaseAuth implements Auth {
  constructor(private readonly client: () => Promise<SupabaseClient>) {}

  async signIn(email: string, password: string): Promise<Result<void, SignInFailure>> {
    const supabase = await this.client();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (!error) return ok(undefined);
    // 400 invalid_credentials covers both a wrong password and an unknown email.
    if (error.status === 400 || error.code === "invalid_credentials") return err({ kind: "invalid-credentials" });
    return err({ kind: "unavailable", detail: error.message });
  }

  async signOut(): Promise<void> {
    const supabase = await this.client();
    await supabase.auth.signOut({ scope: "local" });
  }

  /** Verifies the JWT (getClaims), never trusting the session cookie as is. */
  async currentOwner(): Promise<Owner | null> {
    const supabase = await this.client();
    const { data, error } = await supabase.auth.getClaims();
    const claims = data?.claims;
    if (error || !claims?.sub || claims.role !== "authenticated") return null;
    return { id: ownerId(claims.sub), email: typeof claims.email === "string" ? claims.email : "" };
  }
}
