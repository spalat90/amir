import { notFound } from "next/navigation";
import { connection } from "next/server";
import { container } from "@/server/container";
import { requireOwner } from "@/server/session";
import { Badge } from "@/shared/ui/badge";
import { ButtonLink } from "@/shared/ui/button";
import { formatUnits } from "@/shared/ui/format";
import { PageHeader } from "@/shared/ui/page-header";
import { StockTally } from "@/shared/ui/stock-tally";
import { parseProductId } from "../../domain/product";
import { ArchiveButton } from "../archive-product/archive-button";
import { StockForm } from "../change-stock/stock-form";
import { presentation } from "../labels";
import { ProductPhoto } from "../product-photo";
import { TONE } from "../stock-tone";
import { MovementsTable } from "./movements-table";

/** A perfume: its photo, its shelf, the stock form and the history. Render inside <Suspense>. */
export async function ProductDetail({ productId }: { productId: string }) {
  await connection();
  const owner = await requireOwner();
  const id = parseProductId(productId);
  const detail = id && (await container.productHistory(owner.id).execute(id));
  if (!detail) notFound();
  const { product, stock, status, statusLabel, movements, pictureUrl } = detail;
  const archived = product.archivedAt !== null;
  const kind = presentation(product);

  return (
    <>
      <div className="product-hero">
        <ProductPhoto url={pictureUrl} alt={product.name} size="lg" />
        <div>
          <PageHeader
            title={product.name}
            back={{ href: "/inventario", label: "Inventario" }}
            actions={
              <>
                <ButtonLink href={`/inventario/${product.id}/editar`} variant="secondary">
                  Editar
                </ButtonLink>
                <ArchiveButton productId={product.id} archived={archived} />
              </>
            }
          />
          <dl className="product-facts">
            {product.brand && (
              <div>
                <dt>Marca</dt>
                <dd>{product.brand}</dd>
              </div>
            )}
            {kind && (
              <div>
                <dt>Presentación</dt>
                <dd>{kind}</dd>
              </div>
            )}
            <div>
              <dt>Mínimo</dt>
              <dd>{product.minStock === null ? "Sin mínimo" : formatUnits(product.minStock)}</dd>
            </div>
          </dl>
          <div className="stock-figure">
            <span className="stock-number">{formatUnits(stock)}</span>
            <div className="stack stack-sm">
              <StockTally stock={stock} minStock={product.minStock} tone={TONE[status]} size="lg" />
              <span className="cluster">
                <span className="stock-caption">{stock === 1 ? "frasco en stock" : "frascos en stock"}</span>
                <Badge tone={TONE[status]}>{statusLabel}</Badge>
                {archived && <Badge>Archivado</Badge>}
              </span>
            </div>
          </div>
          {product.description && <p className="page-lead product-description">{product.description}</p>}
        </div>
      </div>

      <section className="stack-lg">
        <div>
          <h2 className="section-title">Mover stock</h2>
          {archived ? <p className="message message-note">El producto está archivado. Restauralo para mover su stock.</p> : <StockForm productId={product.id} />}
        </div>
        <div>
          <h2 className="section-title">Historial</h2>
          <MovementsTable movements={movements} />
        </div>
      </section>
    </>
  );
}
