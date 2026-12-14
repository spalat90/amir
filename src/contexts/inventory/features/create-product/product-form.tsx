"use client";

import { useActionState } from "react";
import { Button, ButtonLink } from "@/shared/ui/button";
import { Field } from "@/shared/ui/field";
import { FormMessages } from "@/shared/ui/form-messages";
import { CONCENTRATIONS } from "../../domain/product";
import { CONCENTRATION_LABEL } from "../labels";
import type { ProductFormState } from "./form-state";

type Action = (state: ProductFormState, formData: FormData) => Promise<ProductFormState>;

/** The product fields, for creating (with an initial stock) and editing (without). */
export function ProductForm({
  action,
  initial,
  submitLabel,
  cancelHref,
  withInitialStock,
}: {
  action: Action;
  initial: ProductFormState;
  submitLabel: string;
  cancelHref: string;
  withInitialStock: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, initial);
  const { values, errors } = state;

  return (
    <form action={formAction} className="panel form">
      {/* No SKU is asked for; a stored one rides along untouched when editing. */}
      <input type="hidden" name="sku" value={values.sku ?? ""} />
      <div className="form-row">
        <Field id="name" label="Nombre" error={errors.name ?? errors.sku}>
          {(a11y) => <input {...a11y} className="input" name="name" required defaultValue={values.name} />}
        </Field>
        <Field id="brand" label="Marca" error={errors.brand}>
          {(a11y) => <input {...a11y} className="input" name="brand" defaultValue={values.brand} />}
        </Field>
      </div>
      <div className="form-row">
        <Field id="concentration" label="Concentración" error={errors.concentration}>
          {(a11y) => (
            <select {...a11y} className="input" name="concentration" defaultValue={values.concentration}>
              <option value="">Sin indicar</option>
              {CONCENTRATIONS.map((c) => (
                <option key={c} value={c}>
                  {CONCENTRATION_LABEL[c]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field id="sizeMl" label="Tamaño (ml)" error={errors.sizeMl}>
          {(a11y) => <input {...a11y} className="input" name="sizeMl" inputMode="numeric" defaultValue={values.sizeMl} />}
        </Field>
        <Field id="minStock" label="Stock mínimo" hint="Por debajo, se marca como stock bajo." error={errors.minStock}>
          {(a11y) => <input {...a11y} className="input" name="minStock" inputMode="numeric" defaultValue={values.minStock} />}
        </Field>
        {withInitialStock && (
          <Field id="initialStock" label="Frascos que tenés hoy" error={errors.initialStock}>
            {(a11y) => <input {...a11y} className="input" name="initialStock" inputMode="numeric" placeholder="0" defaultValue={values.initialStock} />}
          </Field>
        )}
      </div>
      <Field id="description" label="Descripción" error={errors.description}>
        {(a11y) => <textarea {...a11y} className="input" name="description" rows={3} defaultValue={values.description} />}
      </Field>
      <FormMessages error={state.formError} />
      <div className="cluster">
        <Button type="submit" pending={pending}>
          {pending ? "Guardando…" : submitLabel}
        </Button>
        <ButtonLink href={cancelHref} variant="secondary">
          Cancelar
        </ButtonLink>
      </div>
    </form>
  );
}
