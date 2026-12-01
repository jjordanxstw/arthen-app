import { sql } from "drizzle-orm"
import {
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import { user } from "./auth"
import { orders } from "./orders"

export const paymentStatusEnum = pgEnum("payment_status", [
  "pending",
  "submitted",
  "succeeded",
  "failed",
  "expired",
  "refunded",
])

export const proofStatusEnum = pgEnum("proof_status", ["pending", "approved", "rejected"])

export const payments = pgTable(
  "payments",
  {
    id: uuid().primaryKey().defaultRandom(),
    orderId: uuid()
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    provider: text().notNull(),
    providerRef: text(),
    method: text().notNull(),
    amountMinor: integer().notNull(),
    currency: text().notNull().default("THB"),
    status: paymentStatusEnum().notNull().default("pending"),
    /** Bank reference typed when a transfer is confirmed without a reviewed slip. */
    manualReference: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("payments_provider_ref_unique")
      .on(t.provider, t.providerRef)
      .where(sql`provider_ref IS NOT NULL`),
    index("payments_order_idx").on(t.orderId),
  ],
)

export const paymentProofs = pgTable(
  "payment_proofs",
  {
    id: uuid().primaryKey().defaultRandom(),
    paymentId: uuid()
      .notNull()
      .references(() => payments.id, { onDelete: "cascade" }),
    r2Key: text().notNull(),
    declaredAmountMinor: integer(),
    paidAtDeclared: timestamp({ withTimezone: true }),
    status: proofStatusEnum().notNull().default("pending"),
    rejectReason: text(),
    uploadedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    reviewedAt: timestamp({ withTimezone: true }),
    reviewedBy: text().references(() => user.id),
  },
  (t) => [
    index("payment_proofs_payment_idx").on(t.paymentId),
    // The dashboard counts waiting slips on every load.
    index("payment_proofs_pending_idx").on(t.status).where(sql`status = 'pending'`),
  ],
)

/** Webhook idempotency ledger. Empty until a webhook provider exists. */
export const processedEvents = pgTable("processed_events", {
  eventId: text().primaryKey(),
  provider: text().notNull(),
  payload: jsonb().notNull(),
  processedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
})
