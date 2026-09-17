-- A per-day rollup so a twelve-month chart does not scan `orders` on every
-- dashboard load. Every column is derivable from source; `rebuildDailyMetrics`
-- recomputes any day, so this is a cache, not a ledger.

CREATE TABLE "daily_metrics" (
	"day" date PRIMARY KEY NOT NULL,
	"orders" integer DEFAULT 0 NOT NULL,
	"revenue_minor" integer DEFAULT 0 NOT NULL,
	"units" integer DEFAULT 0 NOT NULL,
	"new_customers" integer DEFAULT 0 NOT NULL,
	"returning_customers" integer DEFAULT 0 NOT NULL,
	"expired_orders" integer DEFAULT 0 NOT NULL,
	"cancelled_orders" integer DEFAULT 0 NOT NULL,
	"subscribers" integer DEFAULT 0 NOT NULL
);--> statement-breakpoint

CREATE INDEX "daily_metrics_day_idx" ON "daily_metrics" USING btree ("day" DESC NULLS LAST);
