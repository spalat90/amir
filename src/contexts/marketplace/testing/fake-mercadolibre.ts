import { err, ok, type Result } from "@/shared/kernel/result";
import type { TokenSet } from "../domain/account";
import type { RemoteListing } from "../domain/listing";
import type { RemoteOrder } from "../domain/order";
import type { MeliError, MercadoLibreApi, MercadoLibreAuth } from "../domain/ports";

/**
 * Mercado Libre in memory: one seller's listings and orders, the OAuth dance, and a record of every
 * write. A paid order for a listing takes its unit, as Mercado Libre does (out of stock at 0).
 */
export class FakeMercadoLibre implements MercadoLibreAuth, MercadoLibreApi {
  listingsById = new Map<string, RemoteListing>();
  orders = new Map<string, RemoteOrder & { updatedAt: Date }>();
  /** Every setQuantity call, in order. */
  writes: { itemId: string; quantity: number }[] = [];
  /** Items whose next write Mercado Libre refuses with this message. */
  refuse = new Map<string, string>();
  revoked = false;
  seller = { sellerId: "123456", nickname: "PERFUMES.AMIR" };
  callbackUrl = "https://localhost:3000/api/meli/callback";
  private codes = new Map<string, string>();

  addListing(listing: RemoteListing): this {
    this.listingsById.set(listing.itemId, { ...listing });
    return this;
  }

  /** A buyer pays for `quantity` units of a listing now. */
  sell(itemId: string, orderId: string, now: Date, quantity = 1): RemoteOrder {
    const listing = this.listingsById.get(itemId);
    if (listing) {
      const left = Math.max(0, listing.availableQuantity - quantity);
      this.listingsById.set(itemId, {
        ...listing,
        availableQuantity: left,
        ...(left === 0 && { status: "paused", subStatus: ["out_of_stock"] }),
      });
    }
    const order = { orderId, status: "paid", items: [{ itemId, variationId: null, quantity }], closedAt: now, updatedAt: now };
    this.orders.set(orderId, order);
    return order;
  }

  setOrderStatus(orderId: string, status: string, now: Date): void {
    const order = this.orders.get(orderId);
    if (order) this.orders.set(orderId, { ...order, status, updatedAt: now });
  }

  // --- MercadoLibreAuth

  authorizeUrl({ state, codeChallenge }: { state: string; codeChallenge: string }): string {
    const code = `code-${state.slice(0, 8)}`;
    this.codes.set(code, codeChallenge);
    return `${this.callbackUrl}?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`;
  }

  async exchange(code: string, codeVerifier: string): Promise<Result<TokenSet, MeliError>> {
    if (!this.codes.has(code) || !codeVerifier) return err({ kind: "rejected", message: "invalid_grant" });
    this.codes.delete(code);
    return ok({ accessToken: `access-${code}`, refreshToken: `refresh-${code}`, expiresAt: new Date(Date.UTC(2100, 0, 1)) });
  }

  async whoAmI(): Promise<Result<{ sellerId: string; nickname: string }, MeliError>> {
    return ok({ ...this.seller });
  }

  // --- MercadoLibreApi

  async listings(): Promise<Result<RemoteListing[], MeliError>> {
    if (this.revoked) return err({ kind: "needs-reauth" });
    return ok([...this.listingsById.values()].filter((l) => l.status !== "closed").map((l) => ({ ...l })));
  }

  async listing(itemId: string): Promise<Result<RemoteListing, MeliError>> {
    if (this.revoked) return err({ kind: "needs-reauth" });
    const listing = this.listingsById.get(itemId);
    return listing ? ok({ ...listing }) : err({ kind: "not-found" });
  }

  async setQuantity(itemId: string, quantity: number): Promise<Result<void, MeliError>> {
    if (this.revoked) return err({ kind: "needs-reauth" });
    const refusal = this.refuse.get(itemId);
    if (refusal) {
      this.refuse.delete(itemId);
      return err({ kind: "rejected", message: refusal });
    }
    const listing = this.listingsById.get(itemId);
    if (!listing) return err({ kind: "not-found" });
    this.writes.push({ itemId, quantity });
    this.listingsById.set(itemId, {
      ...listing,
      availableQuantity: quantity,
      ...(quantity > 0 ? { status: "active", subStatus: [] } : { status: "paused", subStatus: ["out_of_stock"] }),
    });
    return ok(undefined);
  }

  async ordersUpdatedSince(since: Date): Promise<Result<RemoteOrder[], MeliError>> {
    if (this.revoked) return err({ kind: "needs-reauth" });
    return ok(
      [...this.orders.values()]
        .filter((o) => o.updatedAt.getTime() >= since.getTime())
        .map(({ updatedAt: _u, ...o }) => ({ ...o, items: o.items.map((i) => ({ ...i })) })),
    );
  }

  async order(orderId: string): Promise<Result<RemoteOrder, MeliError>> {
    if (this.revoked) return err({ kind: "needs-reauth" });
    const found = this.orders.get(orderId);
    if (!found) return err({ kind: "not-found" });
    const { updatedAt: _u, ...order } = found;
    return ok({ ...order, items: order.items.map((i) => ({ ...i })) });
  }
}
