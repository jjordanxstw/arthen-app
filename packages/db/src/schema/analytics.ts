import { date, index, integer, pgTable } from "drizzle-orm/pg-core"

/**
 * One row per Bangkok day, written by the 02:00 cron.
 *
 * Every figure here is derivable from `orders` — the point is not to learn
 * anything new but to stop a twelve-month chart from scanning the orders table
 * on every dashboard load. The cron already has the database awake, so filling
 * this costs nothing extra, and a year of history is 365 narrow rows.
 *
 * Deliberately a cache, not a ledger: `rebuildDailyMetrics` recomputes any day
 * from source, so a bad row is one cron run away from being right again.
 */
export const dailyMetrics = pgTable(
  "daily_metrics",
  {
    /** Bangkok calendar day. Orders are numbered by the Bangkok business day. */
    day: date().primaryKey(),
    orders: integer().notNull().default(0),
    /** Only orders that reached `confirmed` or beyond — money actually taken. */
    revenueMinor: integer().notNull().default(0),
    units: integer().notNull().default(0),
    /** An email whose first-ever order landed on this day. */
    newCustomers: integer().notNull().default(0),
    returningCustomers: integer().notNull().default(0),
    /** Holds that lapsed unpaid — the cost of the reservation window. */
    expiredOrders: integer().notNull().default(0),
    cancelledOrders: integer().notNull().default(0),
    subscribers: integer().notNull().default(0),
  },
  (t) => [index("daily_metrics_day_idx").on(t.day.desc())],
)
