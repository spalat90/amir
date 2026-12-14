import "server-only";
import { err, ok, type Result } from "@/shared/kernel/result";
import type { MeliError } from "../domain/ports";

export const API = "https://api.mercadolibre.com";

export interface HttpDeps {
  fetch: typeof fetch;
  /** Waits between retries; tests pass one that does not wait. */
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Mercado Libre's error body: { message, error, status, cause: [...] }. */
function messageOf(body: unknown, status: number): string {
  if (body && typeof body === "object") {
    const b = body as { message?: unknown; error?: unknown; cause?: unknown };
    const causes = Array.isArray(b.cause)
      ? b.cause.map((c) => (c && typeof c === "object" && "message" in c ? String((c as { message: unknown }).message) : "")).filter(Boolean)
      : [];
    const main = typeof b.message === "string" ? b.message : typeof b.error === "string" ? b.error : `HTTP ${status}`;
    return [main, ...causes].join(" — ");
  }
  return `HTTP ${status}`;
}

/**
 * One JSON call with Mercado Libre's error mapping: 401 → needs-reauth, 404 → not-found,
 * 429 and 5xx retried with jittered backoff (3 times), other 4xx → rejected with its message.
 */
export async function call<T>(deps: HttpDeps, url: string, init: RequestInit = {}): Promise<Result<T, MeliError>> {
  const sleep = deps.sleep ?? defaultSleep;
  for (let attempt = 0; ; attempt++) {
    let response: Response;
    try {
      response = await deps.fetch(url, { ...init, headers: { Accept: "application/json", ...init.headers } });
    } catch (error) {
      if (attempt < 3) {
        await sleep(backoff(attempt));
        continue;
      }
      return err({ kind: "unavailable", message: error instanceof Error ? error.message : String(error) });
    }
    const body: unknown = await response.json().catch(() => null);
    if (response.ok) return ok(body as T);
    if ((response.status === 429 || response.status >= 500) && attempt < 3) {
      await sleep(backoff(attempt));
      continue;
    }
    if (response.status === 429) return err({ kind: "rate-limited" });
    if (response.status === 401) return err({ kind: "needs-reauth" });
    if (response.status === 404) return err({ kind: "not-found" });
    if (response.status >= 500) return err({ kind: "unavailable", message: messageOf(body, response.status) });
    return err({ kind: "rejected", message: messageOf(body, response.status) });
  }
}

const backoff = (attempt: number) => 2 ** attempt * 500 + Math.floor(Math.random() * 250);

export const bearer = (token: string): HeadersInit => ({ Authorization: `Bearer ${token}` });
