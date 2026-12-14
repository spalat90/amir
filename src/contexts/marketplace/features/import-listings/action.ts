"use server";

import { refresh } from "next/cache";
import { container } from "@/server/container";
import { requireOwner } from "@/server/session";

export async function importListingsNow(): Promise<void> {
  const owner = await requireOwner();
  await container.importListings(owner.id).execute();
  refresh();
}
