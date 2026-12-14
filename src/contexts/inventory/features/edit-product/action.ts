"use server";

import { redirect } from "next/navigation";
import { container } from "@/server/container";
import { requireOwner } from "@/server/session";
import { parseProductId } from "../../domain/product";
import { describeInvalid, type ProductFormState, productFields, readProductForm, SKU_TAKEN } from "../create-product/form-state";

export async function editProduct(productId: string, _previous: ProductFormState, formData: FormData): Promise<ProductFormState> {
  const owner = await requireOwner();
  const values = readProductForm(formData);
  const id = parseProductId(productId);
  if (!id) return { values, errors: {}, formError: "Ese producto no existe." };
  const result = await container.editProduct(owner.id).execute({ productId: id, fields: productFields(values) });
  if (!result.ok) {
    switch (result.error.kind) {
      case "invalid-product":
        return { values, errors: describeInvalid(result.error) };
      case "sku-taken":
        return { values, errors: { sku: SKU_TAKEN } };
      case "not-found":
        return { values, errors: {}, formError: "Ese producto no existe." };
    }
  }
  redirect(`/inventario/${productId}`);
}
