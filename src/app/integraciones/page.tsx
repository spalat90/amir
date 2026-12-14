import { Suspense } from "react";
import { IntegrationsView } from "@/contexts/marketplace/features/integrations-page/integrations-view";
import { PageHeader } from "@/shared/ui/page-header";

export default function IntegrationsPage() {
  return (
    <>
      <PageHeader
        title="Mercado Libre"
        lead="Cada venta descuenta un frasco. Si te quedan, la publicación vuelve a mostrar una unidad; si no, queda pausada."
      />
      <Suspense fallback={<p className="muted">Cargando…</p>}>
        <IntegrationsView />
      </Suspense>
    </>
  );
}
