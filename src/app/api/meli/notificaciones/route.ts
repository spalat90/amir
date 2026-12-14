import { after, type NextRequest, NextResponse } from "next/server";
import { container } from "@/server/container";
import { applyOrderFor } from "@/server/meli-jobs";
import { handleNotification } from "@/server/meli-routes";

/**
 * Mercado Libre's notifications. It wants a 200 within 500 ms, so this answers at once and does
 * the work afterwards; polling covers anything lost here.
 */
export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  if (container.meliEnabled()) {
    after(async () => {
      await handleNotification(body, {
        ownerOfSeller: (sellerId) => container.accountDirectory().ownerOfSeller(sellerId),
        applyOrder: applyOrderFor,
      });
    });
  }
  return new NextResponse(null, { status: 200 });
}
