import { err, ok, type Result } from "@/shared/kernel/result";
import type { Owner } from "../../domain/owner";
import type { Auth } from "../../domain/ports";

/** The verified owner of this request, for every page and action that touches data. */
export class CurrentOwner {
  constructor(private readonly auth: Auth) {}

  async execute(): Promise<Result<Owner, { kind: "signed-out" }>> {
    const owner = await this.auth.currentOwner();
    return owner ? ok(owner) : err({ kind: "signed-out" });
  }
}
