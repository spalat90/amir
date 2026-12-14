import { createProduct } from "./action";
import { EMPTY_PRODUCT } from "./form-state";
import { ProductForm } from "./product-form";

export function NewProduct() {
  return (
    <ProductForm
      action={createProduct}
      initial={{ values: EMPTY_PRODUCT, errors: {} }}
      submitLabel="Crear producto"
      cancelHref="/inventario"
      withInitialStock
    />
  );
}
