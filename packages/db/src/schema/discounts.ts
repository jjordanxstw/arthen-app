import { sql } from "drizzle-orm"
import {
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core"
import { orders } from "./orders"

export const discountKindEnum = pgEnum("discount_kind", ["percentage", "fixed", "free_shipping"])

/**
 * Promo codes.
 *
 * The rest of the money path has been ready for these since day one:
 * `orders.discount_minor` is a column, `calculateOrderTotal({ discount })`
 * takes an amount, and the order sheet already prints a discount line. All
 * that was missing was somewhere to keep the codes and the rules.
 *
 * Codes are stored upper-cased and matched exactly; the API upper-cases what
 * the shopper types, so "drop01" and "DROP01" are the same code.
 */
export const discounts = pgTable(
  "discounts",
  {
    id: uuid().primaryKey().defaultRandom(),
    code: text().notNull().unique(),
    kind: discountKindEnum().notNull(),
    /** Percent (1–100) for `percentage`; minor units for `fixed`; ignored for free shipping. */
    value: integer().notNull().default(0),
    /** Below this subtotal the code does not apply. */
    minSubtotalMinor: integer().notNull().default(0),
    /** Total redemptions allowed. Null = unlimited. */
    maxRedemptions: integer(),
    /** Redemptions allowed per email. Null = unlimited. */
    maxPerCustomer: integer(),
    redemptions: integer().notNull().default(0),
    startsAt: timestamp({ withTimezone: true }),
    endsAt: timestamp({ withTimezone: true }),
    isActive: boolean().notNull().default(true),
    note: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("discounts_active_idx").on(t.isActive),
    // Percentages are percentages; a "110% off" code is not a thing anyone
    // meant to type, and the database is the right place to say so.
    check("discounts_percentage_range", sql`kind <> 'percentage' OR (value > 0 AND value <= 100)`),
    check("discounts_fixed_positive", sql`kind <> 'fixed' OR value > 0`),
    check("discounts_redemptions_non_negative", sql`redemptions >= 0`),
  ],
)

/**
 * One row per use. The counter on `discounts` is a cache of this.
 *
 * Keyed by email rather than customer id for the same reason the customer
 * screen is: checkout is guest-only and the email is the identity.
 */
export const discountRedemptions = pgTable(
  "discount_redemptions",
  {
    id: uuid().primaryKey().defaultRandom(),
    discountId: uuid()
      .notNull()
      .references(() => discounts.id, { onDelete: "cascade" }),
    orderId: uuid()
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    email: text().notNull(),
    amountMinor: integer().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("discount_redemptions_discount_idx").on(t.discountId),
    index("discount_redemptions_email_idx").on(t.discountId, t.email),
  ],
)
