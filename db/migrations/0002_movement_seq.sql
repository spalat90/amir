DROP INDEX "inventory"."stock_movements_owner_recent";--> statement-breakpoint
DROP INDEX "inventory"."stock_movements_product_recent";--> statement-breakpoint
ALTER TABLE "inventory"."stock_movements" ADD COLUMN "seq" bigint NOT NULL GENERATED ALWAYS AS IDENTITY (sequence name "inventory"."stock_movements_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1);--> statement-breakpoint
CREATE INDEX "stock_movements_owner_recent" ON "inventory"."stock_movements" USING btree ("owner_id","created_at" DESC NULLS LAST,"seq" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "stock_movements_product_recent" ON "inventory"."stock_movements" USING btree ("product_id","created_at" DESC NULLS LAST,"seq" DESC NULLS LAST);