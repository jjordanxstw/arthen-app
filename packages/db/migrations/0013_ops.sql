-- Operations: refunds as records, a notification log, and a shop-wide shipping
-- profile. All additive.

-- ── Refunds ─────────────────────────────────────────────────────────
-- `refunded` was only a status; the transfer reference lived in a note. Now a
-- refund is a row — partial or full — and the total can never exceed the paid.

CREATE TABLE "refunds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"amount_minor" integer NOT NULL,
	"reason" text NOT NULL,
	"transfer_ref" text,
	"restocked" boolean DEFAULT false NOT NULL,
	"closes_order" boolean DEFAULT false NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "refunds_amount_positive" CHECK (amount_minor > 0)
);--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "refunds_order_idx" ON "refunds" USING btree ("order_id");--> statement-breakpoint

-- ── Notification log ────────────────────────────────────────────────
-- "Fail-soft" used to mean "fail silent". Every send now leaves a row, with
-- the rendered body so a resend sends exactly what was meant the first time.

CREATE TYPE "public"."notification_channel" AS ENUM('email', 'line');--> statement-breakpoint
CREATE TYPE "public"."notification_status" AS ENUM('sent', 'failed', 'skipped');--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"channel" "notification_channel" NOT NULL,
	"template" text NOT NULL,
	"recipient" text NOT NULL,
	"subject" text,
	"body" text NOT NULL,
	"status" "notification_status" NOT NULL,
	"error" text,
	"order_id" uuid,
	"resend_of" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notifications_order_idx" ON "notifications" USING btree ("order_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "notifications_created_at_idx" ON "notifications" USING btree ("created_at" DESC NULLS LAST);--> statement-breakpoint

-- ── Shipping profile ────────────────────────────────────────────────
-- Free-over threshold and weight tiers. The default (no tiers, no threshold)
-- is exactly the per-product flat rate that has always applied, so existing
-- orders price identically until the owner changes something.

ALTER TABLE "site_settings" ADD COLUMN "shipping" jsonb DEFAULT '{"freeOverMinor":null,"weightTiers":[],"overweightMinor":null}'::jsonb NOT NULL;
