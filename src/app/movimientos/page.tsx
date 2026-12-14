import { Suspense } from "react";
import { RecentMovementsList } from "@/contexts/inventory/features/recent-movements/recent-movements";
import { PageHeader } from "@/shared/ui/page-header";

export default function MovementsPage() {
  return (
    <>
      <PageHeader title="Movimientos" lead="Cada frasco que entró o salió, el más reciente primero." />
      <Suspense fallback={<p className="muted">Cargando…</p>}>
        <RecentMovementsList />
      </Suspense>
    </>
  );
}
