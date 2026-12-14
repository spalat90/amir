import "server-only";
import { timingSafeEqual } from "node:crypto";
import type { OwnerId } from "@/shared/kernel/owner";

/** The cookie that carries the OAuth state and PKCE verifier from "Conectar" to the callback. */
export const OAUTH_COOKIE = "amir_meli_oauth";
export const OAUTH_COOKIE_MAX_AGE = 10 * 60;

export interface OAuthCookie {
  state: string;
  codeVerifier: string;
  ownerId: string;
}

export function readOAuthCookie(raw: string | undefined): OAuthCookie | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<OAuthCookie>;
    return typeof value.state === "string" && typeof value.codeVerifier === "string" && typeof value.ownerId === "string"
      ? { state: value.state, codeVerifier: value.codeVerifier, ownerId: value.ownerId }
      : null;
  } catch {
    return null;
  }
}

/** The poller's shared secret, compared in constant time. No secret configured: always refused. */
export function authorizedCron(header: string | null, secret: string | undefined): boolean {
  if (!secret || !header?.startsWith("Bearer ")) return false;
  const given = Buffer.from(header.slice("Bearer ".length));
  const expected = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export interface Notification {
  topic: string;
  resource: string;
  user_id: number | string;
}

/** An order id from an `orders_v2` notification ("/orders/2000003508419013"), or null for anything else. */
export function orderIdOf(body: unknown): { sellerId: string; orderId: string } | null {
  if (!body || typeof body !== "object") return null;
  const n = body as Partial<Notification>;
  if (n.topic !== "orders_v2" || typeof n.resource !== "string" || n.user_id === undefined) return null;
  const match = /^\/orders\/(\d+)$/.exec(n.resource);
  return match ? { sellerId: String(n.user_id), orderId: match[1] } : null;
}

/**
 * The webhook's work, after Mercado Libre has its 200: find the owner of the seller (privileged
 * lookup), then apply the order as that owner. Unknown sellers and other topics change nothing.
 */
export async function handleNotification(
  body: unknown,
  deps: { ownerOfSeller: (sellerId: string) => Promise<OwnerId | null>; applyOrder: (owner: OwnerId, orderId: string) => Promise<void> },
): Promise<"applied" | "ignored"> {
  const target = orderIdOf(body);
  if (!target) return "ignored";
  const owner = await deps.ownerOfSeller(target.sellerId);
  if (!owner) return "ignored";
  await deps.applyOrder(owner, target.orderId);
  return "applied";
}
