CREATE TABLE "holding_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"noted_on" date NOT NULL,
	"body" text NOT NULL,
	"is_published" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "maintenance_active" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "maintenance_heading" text DEFAULT 'ARTHEN' NOT NULL;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "maintenance_message" text DEFAULT 'we are updating —' NOT NULL;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "maintenance_logo_r_2_key" text;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "maintenance_status_code" integer DEFAULT 503 NOT NULL;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "maintenance_allow_orders" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "maintenance_password_hash" text;--> statement-breakpoint
CREATE INDEX "holding_notes_noted_on_idx" ON "holding_notes" USING btree ("noted_on" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_maintenance_status" CHECK (maintenance_status_code IN (200, 503));