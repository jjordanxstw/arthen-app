import {
  bigint,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core"
import { user } from "./auth"

export const subscriberStatusEnum = pgEnum("subscriber_status", ["subscribed", "unsubscribed"])

/**
 * Email signups.
 *
 * This was `waitlist`, back when a `/waitlist` page asked for a size, a height
 * and a weight. That page is gone and the only thing that posts here now is
 * the subscribe box on the cover, which sends an address and nothing else —
 * so the fit columns went with it.
 *
 * `unsubscribeToken` exists because Thailand's PDPA requires a working opt-out
 * on marketing mail, and the link has to work without a login.
 */
export const subscribers = pgTable(
  "subscribers",
  {
    id: uuid().primaryKey().defaultRandom(),
    email: text().notNull().unique(),
    status: subscriberStatusEnum().notNull().default("subscribed"),
    /** Where they signed up — "cover", "footer", "checkout", "import". */
    source: text(),
    unsubscribeToken: text().notNull().unique(),
    tags: text().array().notNull().default([]),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("subscribers_created_at_idx").on(t.createdAt.desc())],
)

/** Append-only audit of every mutating admin action, with before/after. */
export const adminActions = pgTable(
  "admin_actions",
  {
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
  },
  // The audit screen pages newest-first, and this table only ever grows.
  (t) => [index("admin_actions_created_at_idx").on(t.createdAt.desc())],
)

/** Media library — lets admin reuse images across products and content. */
export const media = pgTable(
  "media",
  {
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
  },
  (t) => [index("media_created_at_idx").on(t.createdAt.desc())],
)
