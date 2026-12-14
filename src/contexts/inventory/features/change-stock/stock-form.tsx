"use client";

import { useActionState } from "react";
import { Button } from "@/shared/ui/button";
import { Field } from "@/shared/ui/field";
import { FormMessages } from "@/shared/ui/form-messages";
import { changeStock, type ChangeStockState } from "./action";

const KIND_LABEL = { in: "Sumar", out: "Restar", set: "Fijar en" } as const;

/** Add, remove or set the stock, with an optional reason. */
export function StockForm({ productId }: { productId: string }) {
  const [state, action, pending] = useActionState<ChangeStockState, FormData>(changeStock.bind(null, productId), {
    kind: "in",
    quantity: "",
    reason: "",
  });
  return (
    <form action={action} className="panel form">
      <fieldset className="field">
        <legend className="field-label">Qué querés hacer</legend>
        <div className="segmented">
          {(Object.keys(KIND_LABEL) as (keyof typeof KIND_LABEL)[]).map((kind) => (
            <label key={kind}>
              <input type="radio" name="kind" value={kind} defaultChecked={state.kind === kind} />
              {KIND_LABEL[kind]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="form-row form-row-stock">
        <Field id={`quantity-${productId}`} label="Frascos">
          {(a11y) => <input {...a11y} className="input" name="quantity" inputMode="numeric" required defaultValue={state.quantity} />}
        </Field>
        <Field id={`reason-${productId}`} label="Motivo" hint="Opcional: venta en local, conteo, devolución.">
          {(a11y) => <input {...a11y} className="input" name="reason" maxLength={500} defaultValue={state.reason} />}
        </Field>
      </div>
      <FormMessages error={state.error} done={state.done} />
      <div>
        <Button type="submit" pending={pending}>
          {pending ? "Guardando…" : "Registrar movimiento"}
        </Button>
      </div>
    </form>
  );
}
