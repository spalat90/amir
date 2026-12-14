import { err, type Result } from "@/shared/kernel/result";
import type { Account } from "../../domain/account";
import type { ConnectError, MeliError, MercadoLibreAuth, PkceSource } from "../../domain/ports";
import type { MarketplaceDeps } from "../deps";

/** The first half of OAuth: where to send the owner, and what to remember for the callback. */
export class StartConnection {
  constructor(private readonly deps: { auth: MercadoLibreAuth; pkce: PkceSource }) {}

  execute(): { url: string; state: string; codeVerifier: string } {
    const { state, codeVerifier, codeChallenge } = this.deps.pkce.create();
    return { url: this.deps.auth.authorizeUrl({ state, codeChallenge }), state, codeVerifier };
  }
}

export type CompleteConnectionError = ConnectError | MeliError | { kind: "bad-state" } | { kind: "denied" };

/** The callback: checks the state, exchanges the code, learns the seller and stores the account. */
export class CompleteConnection {
  constructor(private readonly deps: MarketplaceDeps & { auth: MercadoLibreAuth }) {}

  async execute(input: {
    code: string | null;
    error: string | null;
    state: string | null;
    expected: { state: string; codeVerifier: string; ownerId: string } | null;
  }): Promise<Result<Account, CompleteConnectionError>> {
    const { expected } = input;
    if (!expected || !input.state || input.state !== expected.state || expected.ownerId !== this.deps.ownerId) return err({ kind: "bad-state" });
    if (input.error || !input.code) return err({ kind: "denied" });

    const tokens = await this.deps.auth.exchange(input.code, expected.codeVerifier);
    if (!tokens.ok) return tokens;
    const me = await this.deps.auth.whoAmI(tokens.value.accessToken);
    if (!me.ok) return me;

    const now = this.deps.clock.now();
    return this.deps.unit.run(async ({ accounts, log }) => {
      const connected = await accounts.connect({ ownerId: this.deps.ownerId, ...me.value, tokens: tokens.value }, now);
      if (connected.ok) {
        await log.add({ kind: "import", message: `Cuenta ${me.value.nickname} conectada`, itemId: null, orderId: null, createdAt: now });
      }
      return connected;
    });
  }
}
