import type { OwnerId } from "@/shared/kernel/owner";
import { err, ok, type Result } from "@/shared/kernel/result";
import type { Owner } from "../domain/owner";
import type { Auth, SignInFailure } from "../domain/ports";

/** Accounts in memory and one session, like a browser's cookies. */
export class FakeAuth implements Auth {
  private session: Owner | null = null;
  private readonly accounts = new Map<string, { id: OwnerId; password: string }>();
  unavailable = false;

  addAccount(id: OwnerId, email: string, password: string): this {
    this.accounts.set(email, { id, password });
    return this;
  }

  async signIn(email: string, password: string): Promise<Result<void, SignInFailure>> {
    if (this.unavailable) return err({ kind: "unavailable", detail: "down" });
    const account = this.accounts.get(email);
    if (!account || account.password !== password) return err({ kind: "invalid-credentials" });
    this.session = { id: account.id, email };
    return ok(undefined);
  }

  async signOut(): Promise<void> {
    this.session = null;
  }

  async currentOwner(): Promise<Owner | null> {
    return this.session;
  }
}
