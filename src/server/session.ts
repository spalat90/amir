import "server-only";
import { redirect } from "next/navigation";
import type { Owner } from "@/contexts/access/public-api";
import { container } from "./container";

/** The verified owner of this request; without one, off to the sign-in page. For pages and actions. */
export async function requireOwner(): Promise<Owner> {
  const owner = await container.currentOwner().execute();
  if (!owner.ok) redirect("/ingresar");
  return owner.value;
}
