"use server";

import { redirect } from "next/navigation";
import { container } from "@/server/container";
import { requireOwner } from "@/server/session";
import { describeInvalid, type ProductFormState, productFields, readProductForm, SKU_TAKEN } from "./form-state";

export async function createProduct(_previous: ProductFormState, formData: FormData): Promise<ProductFormState> {
  const owner = await requireOwner();
  const values = readProductForm(formData);
  const result = await container
    .createProduct(owner.id)
    .execute({ ownerId: owner.id, fields: productFields(values), initialStock: values.initialStock });
  if (!result.ok) {
    switch (result.error.kind) {
      case "invalid-product":
        return { values, errors: describeInvalid(result.error) };
      case "sku-taken":
        return { values, errors: { sku: SKU_TAKEN } };
      case "invalid-initial-stock":
        return { values, errors: { initialStock: "Tiene que ser un número entero de 0 o más." } };
    }
  }
  redirect(`/inventario/${result.value}`);
}
