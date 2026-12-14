import { err, type Result } from "@/shared/kernel/result";
import type { Auth, SignInFailure } from "../../domain/ports";

export interface SignInInput {
  email: string;
  password: string;
}

export type SignInError = SignInFailure | { kind: "missing-fields" };

/** Signs in with email and password. Says nothing about which of the two was wrong. */
export class SignIn {
  constructor(private readonly auth: Auth) {}

  async execute(input: SignInInput): Promise<Result<void, SignInError>> {
    const email = input.email.trim().toLowerCase();
    if (!email || !input.password) return err({ kind: "missing-fields" });
    return this.auth.signIn(email, input.password);
  }
}
