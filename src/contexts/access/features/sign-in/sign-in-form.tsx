"use client";

import { useActionState } from "react";
import { Button } from "@/shared/ui/button";
import { Field } from "@/shared/ui/field";
import { FormMessages } from "@/shared/ui/form-messages";
import { signIn, type SignInState } from "./action";

/** Email and password, nothing else: there is no sign-up. */
export function SignInForm({ volver }: { volver: string }) {
  const [state, action, pending] = useActionState<SignInState, FormData>(signIn, { email: "" });
  return (
    <form action={action} className="panel form">
      <input type="hidden" name="volver" value={volver} />
      <Field id="email" label="Email">
        {(a11y) => <input {...a11y} className="input" name="email" type="email" autoComplete="email" required defaultValue={state.email} />}
      </Field>
      <Field id="password" label="Contraseña">
        {(a11y) => <input {...a11y} className="input" name="password" type="password" autoComplete="current-password" required />}
      </Field>
      <FormMessages error={state.error} />
      <Button type="submit" pending={pending}>
        {pending ? "Ingresando…" : "Ingresar"}
      </Button>
    </form>
  );
}
