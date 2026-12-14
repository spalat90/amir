-- The app runs as `authenticated` (asOwner); RLS decides which rows. Events are append-only.
GRANT USAGE ON SCHEMA "marketplace" TO "authenticated";--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "marketplace"."meli_accounts" TO "authenticated";--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "marketplace"."meli_listings" TO "authenticated";--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "marketplace"."meli_orders" TO "authenticated";--> statement-breakpoint
GRANT SELECT, INSERT ON "marketplace"."sync_events" TO "authenticated";
