import { cookies } from "next/headers";
import { type NextRequest, NextResponse } from "next/server";
import { container } from "@/server/container";
import { OAUTH_COOKIE, OAUTH_COOKIE_MAX_AGE } from "@/server/meli-routes";

/**
 * "Conectar Mercado Libre": a full-page navigation (not a Server Action, whose redirect the client
 * router would follow) that remembers the state and PKCE verifier, then sends the owner to Mercado Libre.
 */
export async function GET(request: NextRequest) {
  const owner = await container.currentOwner().execute();
  if (!owner.ok) return NextResponse.redirect(new URL("/ingresar?volver=/ajustes", request.url));
  if (!container.meliEnabled()) return NextResponse.redirect(new URL("/ajustes", request.url));

  const { url, state, codeVerifier } = container.startConnection().execute();
  (await cookies()).set(OAUTH_COOKIE, JSON.stringify({ state, codeVerifier, ownerId: owner.value.id }), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/api/meli",
    maxAge: OAUTH_COOKIE_MAX_AGE,
  });
  return NextResponse.redirect(new URL(url, request.url));
}
