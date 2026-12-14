import "server-only";
import { err, ok, type Result } from "@/shared/kernel/result";
import type { RemoteListing } from "../domain/listing";
import type { RemoteOrder } from "../domain/order";
import type { MeliError, MercadoLibreApi } from "../domain/ports";
import { API, bearer, call, type HttpDeps } from "./mercadolibre-http";

/** Mercado Libre's item, as much of it as AMIR reads. */
export interface MeliItem {
  id: string;
  title: string;
  status: string;
  sub_status?: string[];
  available_quantity: number;
  permalink: string;
  thumbnail?: string;
  pictures?: { secure_url?: string; url?: string }[];
  seller_custom_field?: string | null;
  attributes?: { id: string; value_name?: string | null }[];
  variations?: unknown[];
}

export interface MeliOrder {
  id: number | string;
  status: string;
  date_closed?: string | null;
  order_items: { item: { id: string; variation_id?: number | string | null }; quantity: number }[];
}

const https = (url: string | undefined) => (url ? url.replace(/^http:\/\//, "https://") : null);

/** SELLER_SKU is where Mercado Libre keeps the SKU; seller_custom_field is the older place. */
export function toRemoteListing(item: MeliItem): RemoteListing {
  const attributeSku = item.attributes?.find((a) => a.id === "SELLER_SKU")?.value_name?.trim();
  const customSku = item.seller_custom_field?.trim();
  return {
    itemId: item.id,
    title: item.title,
    sku: attributeSku || customSku || null,
    status: item.status,
    subStatus: item.sub_status ?? [],
    availableQuantity: item.available_quantity,
    permalink: item.permalink,
    pictureUrl: https(item.pictures?.[0]?.secure_url ?? item.pictures?.[0]?.url ?? item.thumbnail),
    hasVariations: (item.variations?.length ?? 0) > 0,
  };
}

export function toRemoteOrder(order: MeliOrder): RemoteOrder {
  return {
    orderId: String(order.id),
    status: order.status,
    items: order.order_items.map((line) => ({
      itemId: line.item.id,
      variationId: line.item.variation_id == null ? null : String(line.item.variation_id),
      quantity: line.quantity,
    })),
    closedAt: order.date_closed ? new Date(order.date_closed) : null,
  };
}

/** Mercado Libre's date filter format: "2026-12-13T15:00:00.000-00:00". */
const meliDate = (d: Date) => d.toISOString().replace("Z", "-00:00");

const BULK_SIZE = 20;

/** Mercado Libre for one account; it asks for a fresh access token before each call. */
export class MercadoLibreHttpApi implements MercadoLibreApi {
  constructor(private readonly deps: HttpDeps & { token: () => Promise<Result<{ accessToken: string; sellerId: string }, MeliError>> }) {}

  async listings(): Promise<Result<RemoteListing[], MeliError>> {
    const ids = await this.itemIds();
    if (!ids.ok) return ids;
    const listings: RemoteListing[] = [];
    for (let i = 0; i < ids.value.length; i += BULK_SIZE) {
      const batch = await this.get<{ code?: number; status_code?: number; body: MeliItem }[]>(
        `${API}/items/bulk?ids=${ids.value.slice(i, i + BULK_SIZE).join(",")}`,
      );
      if (!batch.ok) return batch;
      for (const entry of batch.value) {
        if ((entry.status_code ?? entry.code) === 200 && entry.body.status !== "closed") listings.push(toRemoteListing(entry.body));
      }
    }
    return ok(listings);
  }

  async listing(itemId: string): Promise<Result<RemoteListing, MeliError>> {
    const item = await this.get<MeliItem>(`${API}/items/${encodeURIComponent(itemId)}`);
    return item.ok ? ok(toRemoteListing(item.value)) : item;
  }

  async setQuantity(itemId: string, quantity: number): Promise<Result<void, MeliError>> {
    const token = await this.deps.token();
    if (!token.ok) return token;
    const result = await call<unknown>(this.deps, `${API}/items/${encodeURIComponent(itemId)}`, {
      method: "PUT",
      headers: { ...bearer(token.value.accessToken), "Content-Type": "application/json" },
      body: JSON.stringify({ available_quantity: quantity }),
    });
    return result.ok ? ok(undefined) : result;
  }

  async ordersUpdatedSince(since: Date): Promise<Result<RemoteOrder[], MeliError>> {
    const token = await this.deps.token();
    if (!token.ok) return token;
    const orders: RemoteOrder[] = [];
    for (let offset = 0; ; offset += 50) {
      const params = new URLSearchParams({
        seller: token.value.sellerId,
        "order.date_last_updated.from": meliDate(since),
        sort: "date_desc",
        limit: "50",
        offset: String(offset),
      });
      const page = await call<{ results: MeliOrder[]; paging: { total: number } }>(this.deps, `${API}/orders/search?${params}`, {
        headers: bearer(token.value.accessToken),
      });
      if (!page.ok) return page;
      orders.push(...page.value.results.map(toRemoteOrder));
      if (page.value.results.length === 0 || offset + 50 >= page.value.paging.total) return ok(orders);
    }
  }

  async order(orderId: string): Promise<Result<RemoteOrder, MeliError>> {
    const order = await this.get<MeliOrder>(`${API}/orders/${encodeURIComponent(orderId)}`);
    return order.ok ? ok(toRemoteOrder(order.value)) : order;
  }

  /** Every item id of the seller, by scan (no 1000-result ceiling). */
  private async itemIds(): Promise<Result<string[], MeliError>> {
    const token = await this.deps.token();
    if (!token.ok) return token;
    const ids: string[] = [];
    let scrollId: string | null = null;
    for (let page = 0; page < 1000; page++) {
      const params: URLSearchParams = new URLSearchParams({ search_type: "scan", limit: "100", ...(scrollId ? { scroll_id: scrollId } : {}) });
      const result: Result<{ results: string[]; scroll_id?: string | null }, MeliError> = await call<{ results: string[]; scroll_id?: string | null }>(
        this.deps,
        `${API}/users/${encodeURIComponent(token.value.sellerId)}/items/search?${params}`,
        { headers: bearer(token.value.accessToken) },
      );
      if (!result.ok) return result;
      ids.push(...result.value.results);
      scrollId = result.value.scroll_id ?? null;
      if (!scrollId || result.value.results.length === 0) return ok([...new Set(ids)]);
    }
    return err({ kind: "unavailable", message: "too many pages of listings" });
  }

  private async get<T>(url: string): Promise<Result<T, MeliError>> {
    const token = await this.deps.token();
    if (!token.ok) return token;
    return call<T>(this.deps, url, { headers: bearer(token.value.accessToken) });
  }
}
