import { cookies } from "next/headers";
import { type NextRequest, NextResponse } from "next/server";
import { container } from "@/server/container";
import { OAUTH_COOKIE, readOAuthCookie } from "@/server/meli-routes";

/** Mercado Libre sends the owner back here with a code (or an error) after authorizing AMIR. */
export async function GET(request: NextRequest) {
  const back = (path: string) => NextResponse.redirect(new URL(path, request.url));
  const owner = await container.currentOwner().execute();
  if (!owner.ok) return back("/ingresar?volver=/ajustes");
  if (!container.meliEnabled()) return back("/ajustes");

  const cookieStore = await cookies();
  const expected = readOAuthCookie(cookieStore.get(OAUTH_COOKIE)?.value);
  cookieStore.delete(OAUTH_COOKIE);

  const params = request.nextUrl.searchParams;
  const connected = await container.completeConnection(owner.value.id).execute({
    code: params.get("code"),
    error: params.get("error"),
    state: params.get("state"),
    expected,
  });
  if (!connected.ok) return back(`/ajustes?error=${encodeURIComponent(connected.error.kind)}`);

  await container.importListings(owner.value.id).execute();
  return back("/integraciones?conectado=1");
}
