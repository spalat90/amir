import type { FieldProblem, InvalidProduct, ProductField, ProductInput } from "../../domain/product";

/** What a product form shows after a failed save: what was typed and what is wrong. */
export interface ProductFormState {
  values: ProductInput & { initialStock: string };
  errors: Partial<Record<ProductField | "initialStock", string>>;
  formError?: string;
}

export const EMPTY_PRODUCT: ProductFormState["values"] = {
  sku: "",
  name: "",
  brand: "",
  concentration: "",
  sizeMl: "",
  description: "",
  minStock: "",
  initialStock: "",
};

export function readProductForm(formData: FormData): ProductFormState["values"] {
  const get = (name: string) => String(formData.get(name) ?? "");
  return {
    sku: get("sku"),
    name: get("name"),
    brand: get("brand"),
    concentration: get("concentration"),
    sizeMl: get("sizeMl"),
    description: get("description"),
    minStock: get("minStock"),
    initialStock: get("initialStock"),
  };
}

/** The product's own fields out of a form's values (the initial stock is not one). */
export function productFields(values: ProductFormState["values"]): ProductInput {
  const { sku, name, brand, concentration, sizeMl, description, minStock } = values;
  return { sku, name, brand, concentration, sizeMl, description, minStock };
}

const PROBLEM: Record<FieldProblem["problem"], string> = {
  required: "Es obligatorio.",
  "too-long": "Es demasiado largo.",
  "not-a-whole-number": "Tiene que ser un número entero, sin signo ni decimales.",
  "not-positive": "Tiene que ser mayor que cero.",
  "unknown-option": "Elegí una de las opciones.",
};

export function describeInvalid(error: InvalidProduct): ProductFormState["errors"] {
  return Object.fromEntries(error.problems.map(({ field, problem }) => [field, PROBLEM[problem]]));
}

export const SKU_TAKEN = "Ya tenés otro producto con ese SKU.";
