"use server";

import { redirect } from "next/navigation";
import { container } from "@/server/container";
import { safeReturnPath } from "../../domain/return-path";
import type { SignInError } from "./use-case";

export interface SignInState {
  /** What the user typed, so the form keeps it after a failed attempt. */
  email: string;
  error?: string;
}

function describe(error: SignInError): string {
  switch (error.kind) {
    case "missing-fields":
      return "Completá el email y la contraseña.";
    case "invalid-credentials":
      return "El email o la contraseña no son correctos.";
    case "unavailable":
      return "No pudimos conectar con el servicio de ingreso. Probá de nuevo en un rato.";
  }
}

export async function signIn(_previous: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "");
  const result = await container.signIn().execute({ email, password: String(formData.get("password") ?? "") });
  if (!result.ok) return { email, error: describe(result.error) };
  redirect(safeReturnPath(String(formData.get("volver") ?? "")));
}
