import type { StatusStamp, ThaiAddress } from "@arthen/contracts"
import { ORDER_STATUSES } from "@arthen/core"
import { sql } from "drizzle-orm"
import {
  boolean,
  char,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core"
import { sellingModeEnum, variants } from "./catalog"

export const orderStatusEnum = pgEnum("order_status", ORDER_STATUSES)
export const reservationModeEnum = pgEnum("reservation_mode", ["quota", "stock"])

export const orders = pgTable(
  "orders",
  {
    id: uuid().primaryKey().defaultRandom(),
    orderNumber: text().notNull().unique(),
    /**
     * Capability token for the public pay page. Order numbers are sequential
     * (spec format), so payment endpoints require this token or the order's
     * email — a guessed number alone grants nothing.
     */
    payToken: text(),
    email: text().notNull(),
    phone: text().notNull(),
    lineId: text(),
    status: orderStatusEnum().notNull().default("pending_payment"),
    sellingMode: sellingModeEnum().notNull(),
    currency: char({ length: 3 }).notNull().default("THB"),
    subtotalMinor: integer().notNull(),
    shippingMinor: integer().notNull(),
    discountMinor: integer().notNull().default(0),
    totalMinor: integer().notNull(),
    shippingAddress: jsonb().$type<ThaiAddress>().notNull(),
    customerHeightCm: integer(),
    customerWeightKg: integer(),
    note: text(),
    adminNote: text(),
    expiresAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    confirmedAt: timestamp({ withTimezone: true }),
    shippedAt: timestamp({ withTimezone: true }),
    cancelledAt: timestamp({ withTimezone: true }),
    /**
     * Every status this order has been moved to, and when, oldest first.
     * Appended by the repo on every status write (see `stamped` in
     * repo/orders.ts) so the tracking page can date each stage — the three
     * *At columns above only ever covered confirmed, shipped and cancelled.
     */
    statusHistory: jsonb().$type<StatusStamp[]>().notNull().default([]),
  },
  (t) => [
    index("orders_status_idx").on(t.status),
    index("orders_created_at_idx").on(t.createdAt.desc()),
    index("orders_email_idx").on(t.email),
  ],
)

/** Snapshots are mandatory — order history survives any product edit/deletion. */
export const orderItems = pgTable(
  "order_items",
  {
    id: uuid().primaryKey().defaultRandom(),
    orderId: uuid()
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    variantId: uuid()
      .notNull()
      .references(() => variants.id, { onDelete: "restrict" }),
    skuSnapshot: text().notNull(),
    productNameSnapshot: text().notNull(),
    sizeSnapshot: text().notNull(),
    colorSnapshot: text(),
    imageR2KeySnapshot: text(),
    unitPriceMinor: integer().notNull(),
    qty: integer().notNull(),
  },
  (t) => [index("order_items_order_idx").on(t.orderId)],
)

export const reservations = pgTable(
  "reservations",
  {
    id: uuid().primaryKey().defaultRandom(),
    orderId: uuid()
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    variantId: uuid()
      .notNull()
      .references(() => variants.id),
    qty: integer().notNull(),
    mode: reservationModeEnum().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    released: boolean().notNull().default(false),
  },
  (t) => [
    index("reservations_expiry_idx").on(t.expiresAt).where(sql`released = false`),
    index("reservations_order_idx").on(t.orderId),
    check("reservations_qty_positive", sql`qty > 0`),
  ],
)

/** Daily counter backing next_order_number(). */
export const orderCounters = pgTable("order_counters", {
  dateKey: text().primaryKey(), // "YYMMDD" Bangkok
  counter: integer().notNull().default(0),
})
