export type SyncEventKind = "import" | "poll" | "sale" | "listing_update" | "warning" | "error";

/** One thing the integration did or failed to do, for the integrations page. */
export interface SyncEvent {
  kind: SyncEventKind;
  message: string;
  itemId: string | null;
  orderId: string | null;
  createdAt: Date;
}
