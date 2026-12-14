CREATE SCHEMA "marketplace";
--> statement-breakpoint
CREATE TABLE "marketplace"."meli_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid DEFAULT auth.uid() NOT NULL,
	"seller_id" text NOT NULL,
	"nickname" text NOT NULL,
	"access_token_enc" text NOT NULL,
	"refresh_token_enc" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'connected' NOT NULL,
	"orders_cursor" timestamp with time zone,
	"last_sync_at" timestamp with time zone,
	"connected_at" timestamp with time zone NOT NULL,
	CONSTRAINT "meli_accounts_owner_id_unique" UNIQUE("owner_id"),
	CONSTRAINT "meli_accounts_seller_id_unique" UNIQUE("seller_id"),
	CONSTRAINT "meli_accounts_status_known" CHECK ("marketplace"."meli_accounts"."status" in ('connected', 'needs_reauth'))
);
--> statement-breakpoint
ALTER TABLE "marketplace"."meli_accounts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "marketplace"."meli_listings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid DEFAULT auth.uid() NOT NULL,
	"item_id" text NOT NULL,
	"title" text NOT NULL,
	"sku" text,
	"status" text NOT NULL,
	"sub_status" text[] DEFAULT '{}'::text[] NOT NULL,
	"available_quantity" integer NOT NULL,
	"permalink" text NOT NULL,
	"picture_url" text,
	"has_variations" boolean DEFAULT false NOT NULL,
	"product_id" uuid,
	"imported_at" timestamp with time zone NOT NULL,
	CONSTRAINT "meli_listings_owner_item_key" UNIQUE("owner_id","item_id")
);
--> statement-breakpoint
ALTER TABLE "marketplace"."meli_listings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "marketplace"."meli_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid DEFAULT auth.uid() NOT NULL,
	"order_id" text NOT NULL,
	"item_id" text NOT NULL,
	"quantity" integer NOT NULL,
	"status" text NOT NULL,
	"flag_reason" text,
	"product_id" uuid,
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "meli_orders_owner_order_item_key" UNIQUE("owner_id","order_id","item_id"),
	CONSTRAINT "meli_orders_status_known" CHECK ("marketplace"."meli_orders"."status" in ('applied', 'flagged', 'unlinked', 'cancelled_after_sale')),
	CONSTRAINT "meli_orders_quantity_positive" CHECK ("marketplace"."meli_orders"."quantity" > 0)
);
--> statement-breakpoint
ALTER TABLE "marketplace"."meli_orders" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "marketplace"."sync_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid DEFAULT auth.uid() NOT NULL,
	"kind" text NOT NULL,
	"message" text NOT NULL,
	"item_id" text,
	"order_id" text,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "sync_events_kind_known" CHECK ("marketplace"."sync_events"."kind" in ('import', 'poll', 'sale', 'listing_update', 'warning', 'error'))
);
--> statement-breakpoint
ALTER TABLE "marketplace"."sync_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "marketplace"."meli_accounts" ADD CONSTRAINT "meli_accounts_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "auth"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketplace"."meli_listings" ADD CONSTRAINT "meli_listings_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "auth"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketplace"."meli_orders" ADD CONSTRAINT "meli_orders_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "auth"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketplace"."sync_events" ADD CONSTRAINT "sync_events_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "auth"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "meli_listings_product_key" ON "marketplace"."meli_listings" USING btree ("owner_id","product_id") WHERE "marketplace"."meli_listings"."product_id" is not null;--> statement-breakpoint
CREATE INDEX "sync_events_owner_recent" ON "marketplace"."sync_events" USING btree ("owner_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE POLICY "meli_accounts_owner_select" ON "marketplace"."meli_accounts" AS PERMISSIVE FOR SELECT TO "authenticated" USING (owner_id = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "meli_accounts_owner_insert" ON "marketplace"."meli_accounts" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (owner_id = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "meli_accounts_owner_update" ON "marketplace"."meli_accounts" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (owner_id = (select auth.uid())) WITH CHECK (owner_id = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "meli_accounts_owner_delete" ON "marketplace"."meli_accounts" AS PERMISSIVE FOR DELETE TO "authenticated" USING (owner_id = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "meli_listings_owner_select" ON "marketplace"."meli_listings" AS PERMISSIVE FOR SELECT TO "authenticated" USING (owner_id = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "meli_listings_owner_insert" ON "marketplace"."meli_listings" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (owner_id = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "meli_listings_owner_update" ON "marketplace"."meli_listings" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (owner_id = (select auth.uid())) WITH CHECK (owner_id = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "meli_orders_owner_select" ON "marketplace"."meli_orders" AS PERMISSIVE FOR SELECT TO "authenticated" USING (owner_id = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "meli_orders_owner_insert" ON "marketplace"."meli_orders" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (owner_id = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "meli_orders_owner_update" ON "marketplace"."meli_orders" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (owner_id = (select auth.uid())) WITH CHECK (owner_id = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "sync_events_owner_select" ON "marketplace"."sync_events" AS PERMISSIVE FOR SELECT TO "authenticated" USING (owner_id = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "sync_events_owner_insert" ON "marketplace"."sync_events" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (owner_id = (select auth.uid()));