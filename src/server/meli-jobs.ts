import "server-only";
import type { OwnerId } from "@/shared/kernel/owner";
import { container } from "./container";

/** Polls every connected account, one owner at a time; one account failing never stops the others. */
export async function pollAllAccounts(): Promise<{ owners: number; applied: number; failed: number }> {
  const owners = await container.accountDirectory().connectedOwners();
  const summary = { owners: owners.length, applied: 0, failed: 0 };
  for (const owner of owners) {
    try {
      const result = await container.pollOrders(owner).execute();
      if (result.ok) summary.applied += result.value.applied;
      else summary.failed++;
    } catch {
      summary.failed++;
    }
  }
  return summary;
}

/** Fetches one order and applies it as its owner (the webhook's work). */
export async function applyOrderFor(owner: OwnerId, orderId: string): Promise<void> {
  const order = await container.meliApi(owner).order(orderId);
  if (order.ok) await container.applySale(owner).execute(order.value);
}
