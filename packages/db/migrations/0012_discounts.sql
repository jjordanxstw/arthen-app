-- Promo codes. The money path has been ready for these since the first
-- migration — `orders.discount_minor` and `calculateOrderTotal({ discount })`
-- both existed with nothing able to set them. This is the missing half.

CREATE TYPE "public"."discount_kind" AS ENUM('percentage', 'fixed', 'free_shipping');--> statement-breakpoint

CREATE TABLE "discounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"kind" "discount_kind" NOT NULL,
	"value" integer DEFAULT 0 NOT NULL,
	"min_subtotal_minor" integer DEFAULT 0 NOT NULL,
	"max_redemptions" integer,
	"max_per_customer" integer,
	"redemptions" integer DEFAULT 0 NOT NULL,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"is_active" boolean DEFAULT true NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "discounts_code_unique" UNIQUE("code"),
	-- A "110% off" code is not something anyone meant to type.
	CONSTRAINT "discounts_percentage_range" CHECK (kind <> 'percentage' OR (value > 0 AND value <= 100)),
	CONSTRAINT "discounts_fixed_positive" CHECK (kind <> 'fixed' OR value > 0),
	CONSTRAINT "discounts_redemptions_non_negative" CHECK (redemptions >= 0)
);--> statement-breakpoint

CREATE TABLE "discount_redemptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"discount_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"email" text NOT NULL,
	"amount_minor" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

ALTER TABLE "discount_redemptions" ADD CONSTRAINT "discount_redemptions_discount_id_discounts_id_fk" FOREIGN KEY ("discount_id") REFERENCES "public"."discounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discount_redemptions" ADD CONSTRAINT "discount_redemptions_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint

CREATE INDEX "discounts_active_idx" ON "discounts" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "discount_redemptions_discount_idx" ON "discount_redemptions" USING btree ("discount_id");--> statement-breakpoint
-- The per-customer cap reads this on every quote.
CREATE INDEX "discount_redemptions_email_idx" ON "discount_redemptions" USING btree ("discount_id","email");
