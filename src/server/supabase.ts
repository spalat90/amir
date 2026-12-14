import "server-only";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { getConfig } from "./config";

/**
 * A Supabase client for this request, over its cookies. One per request (never shared).
 * Server Components cannot write cookies; there a refresh is left to src/proxy.ts.
 */
export async function createSupabase(): Promise<SupabaseClient> {
  const cookieStore = await cookies();
  const { supabaseUrl, supabasePublishableKey } = getConfig();
  return createServerClient(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          for (const { name, value, options } of toSet) cookieStore.set(name, value, options);
        } catch {
          // Called from a Server Component: the proxy refreshes the session instead.
        }
      },
    },
  });
}
