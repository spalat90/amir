import type { Clock } from "@/shared/kernel/clock";
import type { OwnerId } from "@/shared/kernel/owner";
import type { UnitOfWork } from "@/shared/kernel/unit-of-work";
import type { MarketplaceRepos, MeliError } from "../domain/ports";

/** What every marketplace slice works with: the owner's data and a clock. */
export interface MarketplaceDeps {
  unit: UnitOfWork<MarketplaceRepos>;
  clock: Clock;
  ownerId: OwnerId;
}

/** Spanish for the integrations page. */
export function describeMeliError(error: MeliError): string {
  switch (error.kind) {
    case "needs-reauth":
      return "Mercado Libre rechazó la conexión: reconectá la cuenta.";
    case "rate-limited":
      return "Mercado Libre pidió esperar (demasiadas consultas). Se reintenta en la próxima sincronización.";
    case "not-found":
      return "Mercado Libre no encontró la publicación.";
    case "rejected":
      return `Mercado Libre rechazó el cambio: ${error.message}`;
    case "unavailable":
      return `No se pudo hablar con Mercado Libre: ${error.message}`;
  }
}

/** Logs a failed call and, when the connection is gone, marks the account for reconnection. */
export async function recordFailure(
  deps: MarketplaceDeps,
  error: MeliError,
  context: { what: string; itemId?: string; orderId?: string },
): Promise<void> {
  await deps.unit.run(async ({ accounts, log }) => {
    if (error.kind === "needs-reauth") await accounts.markNeedsReauth();
    await log.add({
      kind: "error",
      message: `${context.what}: ${describeMeliError(error)}`,
      itemId: context.itemId ?? null,
      orderId: context.orderId ?? null,
      createdAt: deps.clock.now(),
    });
  });
}
