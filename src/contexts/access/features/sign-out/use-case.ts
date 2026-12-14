import type { Auth } from "../../domain/ports";

/** Ends the session on this browser. */
export class SignOut {
  constructor(private readonly auth: Auth) {}

  execute(): Promise<void> {
    return this.auth.signOut();
  }
}
