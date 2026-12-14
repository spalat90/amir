import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { container } from "@/server/container";
import { requireOwner } from "@/server/session";
import { Badge, type BadgeTone } from "@/shared/ui/badge";
import { Button, ButtonLink } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";
import { formatDateTime } from "@/shared/ui/format";
import { PHOTO_INTRINSIC } from "@/shared/ui/photo";
import type { Listing } from "../../domain/listing";
import { importListingsNow } from "../import-listings/action";
import { unlinkListing } from "../link-listing/actions";
import { simulateSale } from "../simulate-sale/action";
import { syncListingNow } from "../sync-listing/action";
import { ListingActions } from "./listing-actions";
import { PollButton } from "./poll-button";

const EVENT: Record<string, { label: string; tone: BadgeTone }> = {
  import: { label: "Importación", tone: "neutral" },
  poll: { label: "Ventas", tone: "neutral" },
  sale: { label: "Venta", tone: "accent" },
  listing_update: { label: "Publicación", tone: "ok" },
  warning: { label: "Aviso", tone: "low" },
  error: { label: "Error", tone: "out" },
};
const ATTENTION: Record<string, string> = {
  flagged: "Revisar",
  unlinked: "Sin perfume vinculado",
  cancelled_after_sale: "Cancelada",
  applied: "Aplicada",
};

function listingState(l: Listing): { label: string; tone: BadgeTone } {
  if (l.hasVariations) return { label: "Con variantes, no soportada", tone: "neutral" };
  if (l.status === "active") return { label: `Activa, ${l.availableQuantity} u.`, tone: "ok" };
  if (l.status === "paused" && l.subStatus.includes("out_of_stock")) return { label: "Pausada sin stock", tone: "out" };
  if (l.status === "paused") return { label: "Pausada por vos", tone: "low" };
  return { label: `En Mercado Libre: ${l.status}`, tone: "neutral" };
}

/** Listings, sales to review and the activity log. Render inside <Suspense>. */
export async function IntegrationsView() {
  await connection();
  const owner = await requireOwner();
  if (!container.meliEnabled()) {
    return <EmptyState title="Mercado Libre no está configurado" action={<ButtonLink href="/ajustes" variant="secondary">Ir a Ajustes</ButtonLink>} />;
  }
  const { account, listings, unlinkedProducts, attention, events } = await container.integrationsPage(owner.id).execute();
  if (!account) {
    return (
      <EmptyState title="Todavía no conectaste Mercado Libre" action={<ButtonLink href="/ajustes">Conectar en Ajustes</ButtonLink>}>
        Al conectarla, AMIR trae tus publicaciones y las vincula a tus perfumes por SKU.
      </EmptyState>
    );
  }
  const fake = container.meliFake();

  return (
    <div className="stack-lg">
      {account.status === "needs_reauth" && (
        <p className="message message-error">
          Mercado Libre rechazó la conexión y la sincronización está detenida. <Link href="/ajustes">Reconectá en Ajustes</Link>.
        </p>
      )}
      <div className="cluster">
        <PollButton />
        <form action={importListingsNow}>
          <Button type="submit" variant="secondary">
            Importar publicaciones
          </Button>
        </form>
        <span className="spacer" />
        <span className="muted small">
          Cuenta {account.nickname}. {account.lastSyncAt ? `Última sincronización: ${formatDateTime(account.lastSyncAt)}.` : "Todavía sin sincronizar."}
        </span>
      </div>

      {attention.length > 0 && (
        <section>
          <h2 className="section-title">Para revisar</h2>
          <div className="table-wrap">
            <table className="table table-stack">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Pedido</th>
                  <th>Qué pasó</th>
                </tr>
              </thead>
              <tbody>
                {attention.map((o) => (
                  <tr key={`${o.orderId}-${o.itemId}`}>
                    <td className="nowrap cell-meta">{formatDateTime(o.createdAt)}</td>
                    <td data-label="Pedido">
                      <span>
                        <span className="sku">#{o.orderId}</span>
                        <span className="row-sub">{o.itemId}</span>
                      </span>
                    </td>
                    <td className="cell-lead">
                      <div className="cluster">
                        <Badge tone="low">{ATTENTION[o.status]}</Badge>
                        <span>{o.flagReason}</span>
                        {o.productId && <Link href={`/inventario/${o.productId}`}>Ver el perfume</Link>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section>
        <h2 className="section-title">Publicaciones</h2>
        {listings.length === 0 ? (
          <EmptyState title="No hay publicaciones importadas">Usá “Importar publicaciones” para traerlas de Mercado Libre.</EmptyState>
        ) : (
          <div className="table-wrap">
            <table className="table table-stack">
              <thead>
                <tr>
                  <th>Publicación</th>
                  <th>Estado</th>
                  <th>Perfume en AMIR</th>
                </tr>
              </thead>
              <tbody>
                {listings.map((l) => {
                  const state = listingState(l);
                  return (
                    <tr key={l.itemId}>
                      <td className="cell-lead">
                        <a href={l.permalink} target="_blank" rel="noreferrer" className="row-link">
                          {l.pictureUrl ? (
                            <Image className="photo photo-md" src={l.pictureUrl} alt="" width={PHOTO_INTRINSIC} height={PHOTO_INTRINSIC} unoptimized />
                          ) : (
                            <span className="photo photo-md photo-empty" aria-hidden="true" />
                          )}
                          <span>
                            <span className="row-title">{l.title}</span>
                            <span className="row-sub">
                              {l.itemId}
                              <span className="visually-hidden"> (se abre Mercado Libre)</span>
                            </span>
                          </span>
                        </a>
                      </td>
                      <td data-label="Estado">
                        <Badge tone={state.tone}>{state.label}</Badge>
                      </td>
                      <td className="cell-block" data-label="Perfume en AMIR">
                        {l.hasVariations ? (
                          <span className="muted">No se puede vincular</span>
                        ) : l.productId ? (
                          <div className="stack stack-sm">
                            <Link href={`/inventario/${l.productId}`}>{l.productName}</Link>
                            <div className="cluster">
                              <form action={syncListingNow.bind(null, l.productId)}>
                                <Button type="submit" variant="secondary" size="sm" title="Poner la publicación según el stock">
                                  Sincronizar
                                </Button>
                              </form>
                              <form action={unlinkListing.bind(null, l.itemId)}>
                                <Button type="submit" variant="quiet" size="sm">
                                  Desvincular
                                </Button>
                              </form>
                              {fake && (
                                <form action={simulateSale.bind(null, l.itemId)}>
                                  <Button type="submit" variant="quiet" size="sm">
                                    Simular venta
                                  </Button>
                                </form>
                              )}
                            </div>
                          </div>
                        ) : (
                          <ListingActions itemId={l.itemId} suggestion={l.suggestion} products={unlinkedProducts} />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2 className="section-title">Actividad</h2>
        {events.length === 0 ? (
          <EmptyState title="Sin actividad todavía" />
        ) : (
          <div className="table-wrap">
            <table className="table table-stack">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Tipo</th>
                  <th>Detalle</th>
                </tr>
              </thead>
              <tbody>
                {events.map((e, i) => (
                  <tr key={i}>
                    <td className="nowrap cell-meta">{formatDateTime(e.createdAt)}</td>
                    <td data-label="Tipo">
                      <Badge tone={EVENT[e.kind].tone}>{EVENT[e.kind].label}</Badge>
                    </td>
                    <td className="cell-lead">
                      {e.message}
                      {(e.orderId || e.itemId) && (
                        <span className="row-sub">
                          {e.orderId && `Pedido #${e.orderId}. `}
                          {e.itemId && `Publicación ${e.itemId}.`}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
