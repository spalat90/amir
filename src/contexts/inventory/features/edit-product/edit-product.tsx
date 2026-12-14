import { connection } from "next/server";
import { notFound } from "next/navigation";
import { container } from "@/server/container";
import { requireOwner } from "@/server/session";
import { parseProductId } from "../../domain/product";
import { ProductForm } from "../create-product/product-form";
import { editProduct } from "./action";

/** The edit form, seeded with the product as it is. Render inside <Suspense>. */
export async function EditProductForm({ productId }: { productId: string }) {
  await connection();
  const owner = await requireOwner();
  const id = parseProductId(productId);
  const detail = id && (await container.productHistory(owner.id).execute(id));
  if (!detail) notFound();
  const p = detail.product;
  const text = (value: number | string | null) => (value === null ? "" : String(value));
  return (
    <ProductForm
      action={editProduct.bind(null, productId)}
      initial={{
        values: {
          sku: text(p.sku),
          name: p.name,
          brand: text(p.brand),
          concentration: text(p.concentration),
          sizeMl: text(p.sizeMl),
          description: text(p.description),
          minStock: text(p.minStock),
          initialStock: "",
        },
        errors: {},
      }}
      submitLabel="Guardar cambios"
      cancelHref={`/inventario/${productId}`}
      withInitialStock={false}
    />
  );
}
