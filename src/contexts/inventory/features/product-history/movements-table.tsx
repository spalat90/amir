import Link from "next/link";
import { EmptyState } from "@/shared/ui/empty-state";
import { formatDateTime, formatDelta, formatUnits } from "@/shared/ui/format";
import type { Movement } from "../../domain/stock";
import { MOVEMENT_LABEL } from "../labels";
import { ProductPhoto } from "../product-photo";

type Row = Movement & { productName?: string; pictureUrl?: string | null };

/** Movements newest first; with `withProduct`, each names its product. */
export function MovementsTable({ movements, withProduct = false }: { movements: Row[]; withProduct?: boolean }) {
  if (movements.length === 0) return <EmptyState title="Sin movimientos todavía">Cada entrada, salida, ajuste o venta queda registrada acá.</EmptyState>;
  return (
    <div className="table-wrap">
      <table className="table table-stack">
        <thead>
          <tr>
            <th>Fecha</th>
            {withProduct && <th>Perfume</th>}
            <th>Tipo</th>
            <th className="num">Cambio</th>
            <th className="num">Stock</th>
            <th>Motivo</th>
          </tr>
        </thead>
        <tbody>
          {movements.map((m) => (
            <tr key={m.id}>
              <td className="nowrap cell-meta">{formatDateTime(m.createdAt)}</td>
              {withProduct && (
                <td className="cell-lead">
                  <Link href={`/inventario/${m.productId}`} className="row-link">
                    <ProductPhoto url={m.pictureUrl ?? null} alt="" size="sm" />
                    <span className="row-title">{m.productName}</span>
                  </Link>
                </td>
              )}
              <td data-label="Tipo">{MOVEMENT_LABEL[m.type]}</td>
              <td className="num stock-count" data-label="Cambio">{formatDelta(m.delta)}</td>
              <td className="num" data-label="Stock">
                <span>
                  <span className="muted">{formatUnits(m.previousStock)} a </span>
                  {formatUnits(m.newStock)}
                </span>
              </td>
              <td data-label="Motivo">{m.reason ?? <span className="muted">Sin motivo</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
