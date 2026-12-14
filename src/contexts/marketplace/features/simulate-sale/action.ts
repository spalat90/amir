"use server";

import { refresh } from "next/cache";
import { clock, container } from "@/server/container";
import { fakeMercadoLibre } from "@/server/fake-mercadolibre";
import { requireOwner } from "@/server/session";

/** Dev only (MELI_FAKE=1): a buyer pays for one unit of this listing; then AMIR looks for sales. */
export async function simulateSale(itemId: string): Promise<void> {
  const owner = await requireOwner();
  if (!container.meliFake()) return;
  const now = clock.now();
  fakeMercadoLibre().sell(itemId, String(now.getTime()), now);
  await container.pollOrders(owner.id).execute();
  refresh();
}
