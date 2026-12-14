ALTER TABLE "inventory"."products" DROP CONSTRAINT "products_sku_not_blank";--> statement-breakpoint
ALTER TABLE "inventory"."products" ALTER COLUMN "sku" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "inventory"."products" ADD CONSTRAINT "products_sku_not_blank" CHECK ("inventory"."products"."sku" is null or btrim("inventory"."products"."sku") <> '');