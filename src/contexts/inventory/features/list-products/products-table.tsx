import Link from "next/link";
import { connection } from "next/server";
import { container } from "@/server/container";
import { requireOwner } from "@/server/session";
import { Badge } from "@/shared/ui/badge";
import { ButtonLink } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";
import { StockTally } from "@/shared/ui/stock-tally";
import { formatUnits } from "@/shared/ui/format";
import { presentation } from "../labels";
import { ProductPhoto } from "../product-photo";
import { TONE } from "../stock-tone";

/** The inventory: one row per perfume, the shelf drawn next to the count. Render inside <Suspense>. */
export async function ProductsTable({ search, archived }: { search: string; archived: boolean }) {
  await connection();
  const owner = await requireOwner();
  const rows = await container.listProducts(owner.id).execute({ search, archived });

  if (rows.length === 0) {
    if (search) return <EmptyState title={`Nada coincide con "${search}"`}>Probá con parte del nombre o de la marca.</EmptyState>;
    if (archived) return <EmptyState title="No hay productos archivados" />;
    return (
      <EmptyState title="Todavía no cargaste perfumes" action={<ButtonLink href="/inventario/nuevo">Agregar producto</ButtonLink>}>
        Cada presentación (concentración y tamaño) es un producto. También podés crearlos desde tus publicaciones de Mercado Libre.
      </EmptyState>
    );
  }

  return (
    <div className="table-wrap">
      <table className="table table-stack">
        <thead>
          <tr>
            <th>Perfume</th>
            <th className="num">Stock</th>
            <th>Estado</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const kind = presentation(row);
            return (
              <tr key={row.id}>
                <td className="cell-lead">
                  <Link href={`/inventario/${row.id}`} className="row-link">
                    <ProductPhoto url={row.pictureUrl} alt="" size="md" />
                    <span>
                      <span className="row-title">{row.name}</span>
                      {(row.brand || kind) && <span className="row-sub">{[row.brand, kind].filter(Boolean).join(", ")}</span>}
                    </span>
                  </Link>
                </td>
                <td className="num" data-label="Stock">
                  <span>
                    <span className="stock-cell">
                      <StockTally stock={row.stock} minStock={row.minStock} tone={TONE[row.status]} />
                      <span className="stock-count">{formatUnits(row.stock)}</span>
                    </span>
                    {row.minStock !== null && <span className="row-sub">mínimo {formatUnits(row.minStock)}</span>}
                  </span>
                </td>
                <td data-label="Estado">
                  <Badge tone={TONE[row.status]}>{row.statusLabel}</Badge>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
