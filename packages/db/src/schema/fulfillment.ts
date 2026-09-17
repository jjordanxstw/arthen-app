import { sql } from "drizzle-orm"
import { check, index, integer, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core"
import { user } from "./auth"
import { variants } from "./catalog"
import { orders, reservationModeEnum } from "./orders"

export const shipmentStatusEnum = pgEnum("shipment_status", [
  "pending",
  "in_transit",
  "delivered",
  "failed",
])

export const shipments = pgTable(
  "shipments",
  {
    id: uuid().primaryKey().defaultRandom(),
    orderId: uuid()
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    carrier: text().notNull(),
    trackingNumber: text().notNull(),
    trackingUrl: text(),
    status: shipmentStatusEnum().notNull().default("pending"),
    shippedAt: timestamp({ withTimezone: true }),
    deliveredAt: timestamp({ withTimezone: true }),
  },
  (t) => [index("shipments_order_idx").on(t.orderId)],
)

export const movementReasonEnum = pgEnum("movement_reason", [
  "claim",
  "release",
  "sale",
  "restock",
  "adjust",
  "return",
  "damage",
  "cancel",
])

/** Every inventory change writes a row here. No exceptions. */
export const inventoryMovements = pgTable(
  "inventory_movements",
  {
    id: uuid().primaryKey().defaultRandom(),
    variantId: uuid()
      .notNull()
      .references(() => variants.id),
    delta: integer().notNull(),
    mode: reservationModeEnum().notNull(),
    reason: movementReasonEnum().notNull(),
    refType: text(), // "order" | "reservation" | "manual" …
    refId: text(),
    actorId: text().references(() => user.id),
    note: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("inventory_movements_variant_idx").on(t.variantId, t.createdAt.desc()),
    check("inventory_movements_delta_nonzero", sql`delta <> 0`),
  ],
)
