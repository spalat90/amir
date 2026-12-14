"use server";

import { redirect } from "next/navigation";
import { container } from "@/server/container";

export async function signOut(): Promise<void> {
  await container.signOut().execute();
  redirect("/ingresar");
}
