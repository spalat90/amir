CREATE SCHEMA "inventory";
--> statement-breakpoint
CREATE TYPE "inventory"."movement_type" AS ENUM('INITIAL', 'IN', 'OUT', 'ADJUSTMENT');--> statement-breakpoint
CREATE TABLE "inventory"."products" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid DEFAULT auth.uid() NOT NULL,
	"sku" text NOT NULL,
	"name" text NOT NULL,
	"brand" text,
	"concentration" text,
	"size_ml" integer,
	"description" text,
	"min_stock" integer,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "products_sku_not_blank" CHECK (btrim("inventory"."products"."sku") <> ''),
	CONSTRAINT "products_name_not_blank" CHECK (btrim("inventory"."products"."name") <> ''),
	CONSTRAINT "products_size_ml_positive" CHECK ("inventory"."products"."size_ml" is null or "inventory"."products"."size_ml" > 0),
	CONSTRAINT "products_min_stock_not_negative" CHECK ("inventory"."products"."min_stock" is null or "inventory"."products"."min_stock" >= 0),
	CONSTRAINT "products_concentration_known" CHECK ("inventory"."products"."concentration" is null or "inventory"."products"."concentration" in ('edp', 'edt', 'parfum', 'cologne', 'other'))
);
--> statement-breakpoint
ALTER TABLE "inventory"."products" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "inventory"."inventory" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid DEFAULT auth.uid() NOT NULL,
	"product_id" uuid NOT NULL,
	"physical_stock" integer NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "inventory_product_id_unique" UNIQUE("product_id"),
	CONSTRAINT "inventory_physical_stock_not_negative" CHECK ("inventory"."inventory"."physical_stock" >= 0)
);
--> statement-breakpoint
ALTER TABLE "inventory"."inventory" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "inventory"."stock_movements" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid DEFAULT auth.uid() NOT NULL,
	"product_id" uuid NOT NULL,
	"user_id" uuid DEFAULT auth.uid() NOT NULL,
	"movement_type" "inventory"."movement_type" NOT NULL,
	"quantity_delta" integer NOT NULL,
	"previous_stock" integer NOT NULL,
	"new_stock" integer NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "stock_movements_delta_not_zero" CHECK ("inventory"."stock_movements"."quantity_delta" <> 0),
	CONSTRAINT "stock_movements_arithmetic" CHECK ("inventory"."stock_movements"."new_stock" = "inventory"."stock_movements"."previous_stock" + "inventory"."stock_movements"."quantity_delta"),
	CONSTRAINT "stock_movements_new_stock_not_negative" CHECK ("inventory"."stock_movements"."new_stock" >= 0)
);
--> statement-breakpoint
ALTER TABLE "inventory"."stock_movements" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "inventory"."products" ADD CONSTRAINT "products_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "auth"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory"."inventory" ADD CONSTRAINT "inventory_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "auth"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory"."inventory" ADD CONSTRAINT "inventory_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "inventory"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory"."stock_movements" ADD CONSTRAINT "stock_movements_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "auth"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory"."stock_movements" ADD CONSTRAINT "stock_movements_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "inventory"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory"."stock_movements" ADD CONSTRAINT "stock_movements_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "products_owner_sku_key" ON "inventory"."products" USING btree ("owner_id",lower("sku"));--> statement-breakpoint
CREATE INDEX "stock_movements_owner_recent" ON "inventory"."stock_movements" USING btree ("owner_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "stock_movements_product_recent" ON "inventory"."stock_movements" USING btree ("product_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE POLICY "products_owner_select" ON "inventory"."products" AS PERMISSIVE FOR SELECT TO "authenticated" USING (owner_id = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "products_owner_insert" ON "inventory"."products" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (owner_id = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "products_owner_update" ON "inventory"."products" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (owner_id = (select auth.uid())) WITH CHECK (owner_id = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "inventory_owner_select" ON "inventory"."inventory" AS PERMISSIVE FOR SELECT TO "authenticated" USING (owner_id = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "inventory_owner_insert" ON "inventory"."inventory" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (owner_id = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "inventory_owner_update" ON "inventory"."inventory" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (owner_id = (select auth.uid())) WITH CHECK (owner_id = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "stock_movements_owner_select" ON "inventory"."stock_movements" AS PERMISSIVE FOR SELECT TO "authenticated" USING (owner_id = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "stock_movements_owner_insert" ON "inventory"."stock_movements" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (owner_id = (select auth.uid()));