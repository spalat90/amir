import { Suspense } from "react";
import { ProductDetail } from "@/contexts/inventory/features/product-history/product-detail";

export default function ProductPage({ params }: PageProps<"/inventario/[id]">) {
  return (
    <Suspense fallback={<p className="muted">Cargando…</p>}>
      <Product params={params} />
    </Suspense>
  );
}

async function Product({ params }: Pick<PageProps<"/inventario/[id]">, "params">) {
  const { id } = await params;
  return <ProductDetail productId={id} />;
}
