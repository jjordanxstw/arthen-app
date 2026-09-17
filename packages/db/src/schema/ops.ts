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
import { user } from "./auth"
import { orders } from "./orders"

/**
 * Refunds as records.
 *
 * `refunded` was only ever an order status: the money moved by hand (a bank
 * transfer back to the customer) and the runbook said to note the reference
 * somewhere. This is the somewhere. A refund can be partial — a size swap that
 * costs less, a shipping refund — without touching the order's status.
 */
export const refunds = pgTable(
  "refunds",
  {
    id: uuid().primaryKey().defaultRandom(),
    orderId: uuid()
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    amountMinor: integer().notNull(),
    reason: text().notNull(),
    /** Bank transfer reference, so the audit trail reaches the bank statement. */
    transferRef: text(),
    /** Whether the units went back on the shelf / into the quota. */
    restocked: boolean().notNull().default(false),
    /** True when this refund closed the order (status → refunded). */
    closesOrder: boolean().notNull().default(false),
    createdBy: text().references(() => user.id),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("refunds_order_idx").on(t.orderId),
    check("refunds_amount_positive", sql`amount_minor > 0`),
  ],
)

export const notificationChannelEnum = pgEnum("notification_channel", ["email", "line"])
export const notificationStatusEnum = pgEnum("notification_status", ["sent", "failed", "skipped"])

/**
 * Every message the shop tried to send, and whether it went.
 *
 * The notifier is fail-soft by design — an email that does not send must not
 * break a checkout — but "fail-soft" used to mean "fail silent". Now it means
 * a row here with the error, and a resend button in the order sheet.
 *
 * The rendered subject and body are stored, so a resend sends exactly what was
 * meant the first time, even if the template has since changed.
 */
export const notifications = pgTable(
  "notifications",
  {
    id: uuid().primaryKey().defaultRandom(),
    channel: notificationChannelEnum().notNull(),
    /** "order.confirmed", "proof.rejected", "order.shipped", "admin.new_order" … */
    template: text().notNull(),
    recipient: text().notNull(),
    subject: text(),
    body: text().notNull(),
    status: notificationStatusEnum().notNull(),
    error: text(),
    orderId: uuid().references(() => orders.id, { onDelete: "set null" }),
    /** Set when this row is a resend of an earlier one. */
    resendOf: uuid(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("notifications_order_idx").on(t.orderId, t.createdAt.desc()),
    index("notifications_created_at_idx").on(t.createdAt.desc()),
  ],
)
