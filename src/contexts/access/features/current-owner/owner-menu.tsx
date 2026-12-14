import { connection } from "next/server";
import type { ReactNode } from "react";
import { container } from "@/server/container";
import { SignOutButton } from "../sign-out/sign-out-button";

/** The navigation, the owner's email and "Salir", only with a session. Render inside <Suspense>. */
export async function OwnerMenu({ children }: { children: ReactNode }) {
  await connection();
  const owner = await container.currentOwner().execute();
  if (!owner.ok) return null;
  return (
    <>
      {children}
      <div className="rail-owner">
        <span className="owner-email">{owner.value.email}</span>
        <SignOutButton />
      </div>
    </>
  );
}
