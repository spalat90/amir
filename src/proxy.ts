import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { getConfig } from "@/server/config";

const SIGN_IN = "/ingresar";

/**
 * Refreshes the Supabase session cookie and does the optimistic redirects: no session → the
 * sign-in page (remembering where to return); a session on the sign-in page → the inventory.
 * It authorizes nothing: pages and actions verify the owner themselves.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { supabaseUrl, supabasePublishableKey } = getConfig();
  const supabase = createServerClient(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet, headers) => {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
        for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
      },
    },
  });

  // Also refreshes an expiring session, writing the new cookies through setAll.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  const { pathname, search } = request.nextUrl;
  const onSignIn = pathname === SIGN_IN;

  if (!signedIn && !onSignIn) {
    const url = request.nextUrl.clone();
    url.pathname = SIGN_IN;
    url.search = pathname === "/" ? "" : `?volver=${encodeURIComponent(pathname + search)}`;
    return withCookies(NextResponse.redirect(url), response);
  }
  if (signedIn && onSignIn) {
    const url = request.nextUrl.clone();
    url.pathname = "/inventario";
    url.search = "";
    return withCookies(NextResponse.redirect(url), response);
  }
  return response;
}

/** A redirect that keeps the refreshed session cookies. */
function withCookies(redirect: NextResponse, from: NextResponse): NextResponse {
  for (const cookie of from.cookies.getAll()) redirect.cookies.set(cookie);
  return redirect;
}

export const config = {
  // Everything but Next's assets, files with an extension (favicon, images), and the Mercado Libre
  // endpoints called without a session (the webhook and the poller authenticate themselves).
  matcher: ["/((?!_next/static|_next/image|api/meli/notificaciones|api/meli/sync|.*\\.[a-zA-Z0-9]+$).*)"],
};
