import { connection } from "next/server";
import { container } from "@/server/container";
import { requireOwner } from "@/server/session";
import { Badge } from "@/shared/ui/badge";
import { Button, ButtonLink } from "@/shared/ui/button";
import { formatDateTime } from "@/shared/ui/format";
import { disconnectMercadoLibre } from "../disconnect-account/action";

const CONNECT_ERROR: Record<string, string> = {
  denied: "No se conectó: la autorización en Mercado Libre se canceló.",
  "bad-state": "No se conectó: el pedido venció o no es tuyo. Probá de nuevo.",
  "other-account-connected": "Ya tenés otra cuenta conectada: desconectala primero.",
  "seller-taken": "Esa cuenta de Mercado Libre ya está conectada a otro usuario de AMIR.",
  "needs-reauth": "Mercado Libre rechazó la autorización. Probá de nuevo.",
};

/** The Mercado Libre connection on the settings page. Render inside <Suspense>. */
export async function ConnectionCard({ error }: { error: string | null }) {
  await connection();
  const owner = await requireOwner();

  if (!container.meliEnabled()) {
    return (
      <div className="panel stack">
        <p>La integración con Mercado Libre no está configurada en este servidor.</p>
        <p className="muted small">Faltan MELI_CLIENT_ID, MELI_CLIENT_SECRET, MELI_REDIRECT_URI y TOKEN_ENCRYPTION_KEY. El README explica cómo obtenerlos.</p>
      </div>
    );
  }

  const { account } = await container.integrationsPage(owner.id).execute();
  return (
    <div className="panel stack">
      {error && (
        <p className="message message-error" role="alert">
          {CONNECT_ERROR[error] ?? "No se pudo conectar con Mercado Libre. Probá de nuevo."}
        </p>
      )}
      {container.meliFake() && <p className="message message-note">Modo de prueba: Mercado Libre simulado en memoria.</p>}
      {!account ? (
        <>
          <p>Conectá tu cuenta de vendedor para vincular tus publicaciones, ver sus fotos y descontar un frasco con cada venta.</p>
          {/* A plain link: OAuth needs a full-page navigation. */}
          <div>
            <ButtonLink href="/api/meli/connect" external>
              Conectar Mercado Libre
            </ButtonLink>
          </div>
        </>
      ) : (
        <>
          <dl className="product-facts">
            <div>
              <dt>Cuenta</dt>
              <dd>{account.nickname}</dd>
            </div>
            <div>
              <dt>Estado</dt>
              <dd>{account.status === "connected" ? <Badge tone="ok">Conectada</Badge> : <Badge tone="out">Hay que reconectar</Badge>}</dd>
            </div>
            <div>
              <dt>Última sincronización</dt>
              <dd>{account.lastSyncAt ? formatDateTime(account.lastSyncAt) : "Todavía no"}</dd>
            </div>
          </dl>
          {account.status === "needs_reauth" && (
            <p className="message message-note">Mercado Libre rechazó la conexión. Reconectá para seguir sincronizando; tu stock sigue funcionando.</p>
          )}
          <div className="cluster">
            {account.status === "needs_reauth" && (
              <ButtonLink href="/api/meli/connect" external>
                Reconectar
              </ButtonLink>
            )}
            <ButtonLink href="/integraciones" variant="secondary">
              Ver publicaciones
            </ButtonLink>
            <form action={disconnectMercadoLibre}>
              <Button type="submit" variant="secondary">
                Desconectar
              </Button>
            </form>
          </div>
        </>
      )}
    </div>
  );
}
