-- Phase 2: retire the homepage builder and the waitlist.
--
-- Handwritten rather than generated, because both halves carry data across
-- before anything is dropped and drizzle-kit cannot express that. Order
-- matters: every INSERT ... SELECT runs while its source table still exists.

-- ── The cover ───────────────────────────────────────────────────────
-- `home_sections` had ten types; only `gate` was ever placed on a route
-- (apps/storefront/src/app/(cover)/page.tsx read exactly that one row and
-- ignored the rest). It becomes a column.

ALTER TABLE "site_settings" ADD COLUMN "cover" jsonb DEFAULT '{"effect":"bloom","showSubscribe":true,"navItems":["shop","lookbook","shipping","contact"],"density":"auto"}'::jsonb NOT NULL;--> statement-breakpoint

-- Carry the live gate row over, merged onto the default so a row saved before
-- a field existed still lands complete. `effect: 'cloth'` predates the pixel
-- rooms and was migrated on read; do the same here, once, in SQL.
UPDATE "site_settings" SET "cover" = "cover" || (
  SELECT jsonb_strip_nulls(jsonb_build_object(
    'effect', CASE WHEN hs.content->>'effect' IN ('bloom', 'none')
                   THEN hs.content->>'effect'
                   WHEN hs.content->>'effect' = 'cloth' THEN 'bloom'
                   ELSE NULL END,
    'showSubscribe', hs.content->'showSubscribe',
    'navItems', CASE WHEN jsonb_typeof(hs.content->'navItems') = 'array'
                     THEN hs.content->'navItems' ELSE NULL END,
    'density', COALESCE(hs.content->'density', hs.content->'clothDensity')
  ))
  FROM "home_sections" hs
  WHERE hs.type = 'gate'
  ORDER BY hs.position
  LIMIT 1
)
WHERE "id" = 1 AND EXISTS (SELECT 1 FROM "home_sections" WHERE type = 'gate');--> statement-breakpoint

DROP TABLE "home_sections" CASCADE;--> statement-breakpoint
DROP TYPE "public"."home_section_type";--> statement-breakpoint

-- ── Subscribers ─────────────────────────────────────────────────────
-- `waitlist` asked for a size, a height and a weight for a /waitlist page that
-- no longer exists. The only writer left is the subscribe box on the cover,
-- which sends an address and a source.

CREATE TYPE "public"."subscriber_status" AS ENUM('subscribed', 'unsubscribed');--> statement-breakpoint

CREATE TABLE "subscribers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"status" "subscriber_status" DEFAULT 'subscribed' NOT NULL,
	"source" text,
	-- gen_random_uuid() is core Postgres; gen_random_bytes() would need pgcrypto,
	-- which is one more thing that has to exist on the production database.
	"unsubscribe_token" text DEFAULT replace(gen_random_uuid()::text, '-', '') NOT NULL,
	"tags" text[] DEFAULT '{}' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscribers_email_unique" UNIQUE("email"),
	CONSTRAINT "subscribers_unsubscribe_token_unique" UNIQUE("unsubscribe_token")
);--> statement-breakpoint

-- Keep every address. `source` was already free text on the old table.
INSERT INTO "subscribers" ("email", "source", "created_at")
SELECT w."email", w."source", w."created_at"
FROM "waitlist" w
ON CONFLICT ("email") DO NOTHING;--> statement-breakpoint

DROP TABLE "waitlist" CASCADE;--> statement-breakpoint

CREATE INDEX "subscribers_created_at_idx" ON "subscribers" USING btree ("created_at" DESC NULLS LAST);--> statement-breakpoint

-- ── Columns nothing reads ───────────────────────────────────────────
-- payments.raw          — never written by any code path
-- product_images.blurhash — the editor writes a literal null
-- shipments.packed_photo_r_2_key — one writer, no reader
-- "user".image          — never written, never read (no OAuth provider)

ALTER TABLE "payments" DROP COLUMN "raw";--> statement-breakpoint
ALTER TABLE "product_images" DROP COLUMN "blurhash";--> statement-breakpoint
ALTER TABLE "shipments" DROP COLUMN "packed_photo_r_2_key";--> statement-breakpoint
ALTER TABLE "user" DROP COLUMN "image";
