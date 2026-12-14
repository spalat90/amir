"use server";

import { refresh } from "next/cache";
import { container } from "@/server/container";
import { requireOwner } from "@/server/session";
import type { CreateFromListingError } from "./use-cases";

export interface LinkState {
  error?: string;
}

const LINK_ERROR: Record<CreateFromListingError["kind"], string> = {
  "not-found": "Esa publicación o ese producto ya no están.",
  variations: "Las publicaciones con variantes no se pueden vincular.",
  "already-linked": "La publicación o el producto ya están vinculados.",
  invalid: "Revisá los frascos que tenés hoy.",
};

export async function linkListing(itemId: string, _previous: LinkState, formData: FormData): Promise<LinkState> {
  const owner = await requireOwner();
  const productId = String(formData.get("productId") ?? "");
  if (!productId) return { error: "Elegí un perfume." };
  const result = await container.linkListing(owner.id).execute({ itemId, productId });
  if (!result.ok) return { error: LINK_ERROR[result.error.kind] };
  refresh();
  return {};
}

export async function createProductFromListing(itemId: string, _previous: LinkState, formData: FormData): Promise<LinkState> {
  const owner = await requireOwner();
  const result = await container.createProductFromListing(owner.id).execute({
    itemId,
    initialStock: String(formData.get("initialStock") ?? ""),
  });
  if (!result.ok) return { error: result.error.kind === "invalid" ? `${LINK_ERROR.invalid} (${result.error.message})` : LINK_ERROR[result.error.kind] };
  refresh();
  return {};
}

export async function unlinkListing(itemId: string): Promise<void> {
  const owner = await requireOwner();
  await container.unlinkListing(owner.id).execute({ itemId });
  refresh();
}
