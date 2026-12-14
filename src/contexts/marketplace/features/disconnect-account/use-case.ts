import type { MarketplaceDeps } from "../deps";

/** Deletes the account and its tokens; links, sales and history stay. */
export class DisconnectAccount {
  constructor(private readonly deps: MarketplaceDeps) {}

  execute(): Promise<void> {
    return this.deps.unit.run(async ({ accounts, log }) => {
      const account = await accounts.current();
      if (!account) return;
      await accounts.disconnect();
      await log.add({ kind: "warning", message: `Cuenta ${account.nickname} desconectada`, itemId: null, orderId: null, createdAt: this.deps.clock.now() });
    });
  }
}
