-- Scheduled publishing, customer-written reviews, and a preview token for the
-- holding page. All additive.

-- ── Scheduled publishing ────────────────────────────────────────────
-- `publish_at` is a gate on top of the existing status/flag: a product that is
-- `active` with a future `publish_at` stays invisible until then, and a page
-- likewise. Null means "now", so nothing already live changes.

ALTER TABLE "products" ADD COLUMN "publish_at" timestamp with time zone;
ALTER TABLE "pages" ADD COLUMN "publish_at" timestamp with time zone;

-- ── Reviews from customers ──────────────────────────────────────────
-- Until now every review was typed in by the owner. Customers can now leave
-- one from the link in the delivery email; those rows carry the order they
-- came from (one per order) and the email that wrote it (never shown).

CREATE TYPE "public"."review_source" AS ENUM('owner', 'customer');
ALTER TABLE "reviews" ADD COLUMN "source" "review_source" DEFAULT 'owner' NOT NULL;
ALTER TABLE "reviews" ADD COLUMN "order_id" uuid;
ALTER TABLE "reviews" ADD COLUMN "email" text;
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;
CREATE UNIQUE INDEX "reviews_order_id_unique" ON "reviews" USING btree ("order_id") WHERE "order_id" IS NOT NULL;
CREATE INDEX "reviews_product_published_idx" ON "reviews" USING btree ("product_id") WHERE "is_published";

-- ── Holding-page preview token ──────────────────────────────────────
-- The preview cookie used to be presence-only. It now carries this token,
-- which the storefront checks against the KV mirror; changing the password
-- rotates it, so every open preview ends at once.

ALTER TABLE "site_settings" ADD COLUMN "maintenance_preview_token" text DEFAULT replace(gen_random_uuid()::text, '-', '') NOT NULL;
