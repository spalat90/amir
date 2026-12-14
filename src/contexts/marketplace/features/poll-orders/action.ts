"use server";

import { refresh } from "next/cache";
import { container } from "@/server/container";
import { requireOwner } from "@/server/session";

export interface PollState {
  message?: string;
}

/** "Buscar ventas ahora". */
export async function pollOrdersNow(_previous: PollState): Promise<PollState> {
  const owner = await requireOwner();
  const result = await container.pollOrders(owner.id).execute();
  refresh();
  if (!result.ok) return { message: result.error.kind === "not-connected" ? "Conectá Mercado Libre primero." : "No se pudo consultar Mercado Libre; mirá la actividad." };
  const { seen, applied, flagged } = result.value;
  if (seen === 0) return { message: "No hay ventas nuevas." };
  return { message: `${applied} ${applied === 1 ? "venta aplicada" : "ventas aplicadas"}${flagged ? `, ${flagged} para revisar` : ""}.` };
}
