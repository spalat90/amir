import { NewProduct } from "@/contexts/inventory/features/create-product/new-product";
import { PageHeader } from "@/shared/ui/page-header";

export default function NewProductPage() {
  return (
    <>
      <PageHeader
        title="Agregar producto"
        back={{ href: "/inventario", label: "Inventario" }}
        lead="Cada presentación (concentración y tamaño) es un producto aparte: el de 50 ml y el de 100 ml llevan su propio stock."
      />
      <NewProduct />
    </>
  );
}
