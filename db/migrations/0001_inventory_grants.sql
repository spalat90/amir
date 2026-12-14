-- The app runs as `authenticated` (src/server/db.ts → asOwner); RLS decides which rows.
-- Movements get no UPDATE or DELETE: they are append-only.
GRANT USAGE ON SCHEMA "inventory" TO "authenticated";--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "inventory"."products" TO "authenticated";--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "inventory"."inventory" TO "authenticated";--> statement-breakpoint
GRANT SELECT, INSERT ON "inventory"."stock_movements" TO "authenticated";
