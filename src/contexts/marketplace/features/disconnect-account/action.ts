"use server";

import { refresh } from "next/cache";
import { container } from "@/server/container";
import { requireOwner } from "@/server/session";

export async function disconnectMercadoLibre(): Promise<void> {
  const owner = await requireOwner();
  await container.disconnectAccount(owner.id).execute();
  refresh();
}
