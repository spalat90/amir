import type { Id } from "@/shared/kernel/ids";
import type { OwnerId } from "@/shared/kernel/owner";

export type AccountId = Id<"MeliAccount">;

/** The owner's connected Mercado Libre seller account. Its tokens never leave the adapters. */
export interface Account {
  id: AccountId;
  ownerId: OwnerId;
  sellerId: string;
  nickname: string;
  status: "connected" | "needs_reauth";
  /** Orders updated since this moment are still to be looked at. */
  ordersCursor: Date | null;
  lastSyncAt: Date | null;
}

export interface TokenSet {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
}

/** Refresh this long before the access token expires. */
export const REFRESH_MARGIN_MS = 5 * 60_000;

export const isStale = (expiresAt: Date, now: Date) => expiresAt.getTime() - REFRESH_MARGIN_MS <= now.getTime();
