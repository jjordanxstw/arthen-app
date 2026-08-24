import { bigint, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core"
import { user } from "./auth"
import { products } from "./catalog"

export const waitlist = pgTable("waitlist", {
  id: uuid().primaryKey().defaultRandom(),
  email: text().notNull().unique(),
  lineId: text(),
  productId: uuid().references(() => products.id, { onDelete: "set null" }),
  interestedSize: text(),
  heightCm: integer(),
  weightKg: integer(),
  source: text(),
  notifiedAt: timestamp({ withTimezone: true }),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
})

/** Append-only audit of every mutating admin action, with before/after. */
export const adminActions = pgTable("admin_actions", {
  id: uuid().primaryKey().defaultRandom(),
  actorId: text().references(() => user.id),
  actorEmail: text().notNull(),
  action: text().notNull(), // "product.update", "order.transition", …
  entityType: text().notNull(),
  entityId: text(),
  before: jsonb(),
  after: jsonb(),
  ip: text(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
})

/** Media library — lets admin reuse images across products and content. */
export const media = pgTable("media", {
  id: uuid().primaryKey().defaultRandom(),
  r2Key: text().notNull().unique(),
  filename: text().notNull(),
  mime: text().notNull(),
  sizeBytes: bigint({ mode: "number" }).notNull(),
  width: integer(),
  height: integer(),
  alt: text(),
  uploadedBy: text().references(() => user.id),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
})
