import { Suspense } from "react";
import { EditProductForm } from "@/contexts/inventory/features/edit-product/edit-product";
import { PageHeader } from "@/shared/ui/page-header";

export default function EditProductPage({ params }: PageProps<"/inventario/[id]/editar">) {
  return (
    <>
      <PageHeader title="Editar producto" lead="El stock no se edita acá: se mueve desde la ficha del perfume." />
      <Suspense fallback={<p className="muted">Cargando…</p>}>
        <Edit params={params} />
      </Suspense>
    </>
  );
}

async function Edit({ params }: Pick<PageProps<"/inventario/[id]/editar">, "params">) {
  const { id } = await params;
  return <EditProductForm productId={id} />;
}
