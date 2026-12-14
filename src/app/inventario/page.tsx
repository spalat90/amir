import { Suspense } from "react";
import { ProductsTable } from "@/contexts/inventory/features/list-products/products-table";
import { SearchForm } from "@/contexts/inventory/features/list-products/search-form";
import { ButtonLink } from "@/shared/ui/button";
import { PageHeader } from "@/shared/ui/page-header";

export default function InventoryPage({ searchParams }: PageProps<"/inventario">) {
  return (
    <>
      <PageHeader title="Inventario" lead="Los frascos que tenés, perfume por perfume." actions={<ButtonLink href="/inventario/nuevo">Agregar producto</ButtonLink>} />
      <Suspense fallback={<p className="muted">Cargando…</p>}>
        <Inventory searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Inventory({ searchParams }: Pick<PageProps<"/inventario">, "searchParams">) {
  const params = await searchParams;
  const search = typeof params.q === "string" ? params.q : "";
  const archived = params.archivados === "1";
  return (
    <>
      <SearchForm search={search} archived={archived} />
      {archived && <h2 className="section-title">Archivados</h2>}
      <ProductsTable search={search} archived={archived} />
    </>
  );
}
