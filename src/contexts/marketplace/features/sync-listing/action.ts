"use server";

import { refresh } from "next/cache";
import { container } from "@/server/container";
import { requireOwner } from "@/server/session";

/** Retries bringing one product's listing in line with its stock. */
export async function syncListingNow(productId: string): Promise<void> {
  const owner = await requireOwner();
  await container.syncListing(owner.id).execute(productId);
  refresh();
}
