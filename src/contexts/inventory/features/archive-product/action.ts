"use server";

import { refresh } from "next/cache";
import { container } from "@/server/container";
import { requireOwner } from "@/server/session";
import { parseProductId } from "../../domain/product";

/** Archives or restores; a repeated click (already in that state) changes nothing. */
export async function setArchived(productId: string, archived: boolean): Promise<void> {
  const owner = await requireOwner();
  const id = parseProductId(productId);
  if (id) await container.archiveProduct(owner.id).execute({ productId: id, archived });
  refresh();
}
