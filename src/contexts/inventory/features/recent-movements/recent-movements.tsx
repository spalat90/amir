import { connection } from "next/server";
import { container } from "@/server/container";
import { requireOwner } from "@/server/session";
import { MovementsTable } from "../product-history/movements-table";

/** The owner's latest movements across products. Render inside <Suspense>. */
export async function RecentMovementsList() {
  await connection();
  const owner = await requireOwner();
  const movements = await container.recentMovements(owner.id).execute();
  return <MovementsTable movements={movements} withProduct />;
}
