import { sql } from "drizzle-orm"
import {
  boolean,
  check,
  date,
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
import { products } from "./catalog"
import { orders } from "./orders"

/** Mirrors contracts' listingViewSchema; jsonb so the owner can add rows. */
export interface ListingViewJson {
  label: string
  sort: "featured" | "newest" | "price_asc" | "price_desc"
  featuredOnly: boolean
}

export interface SocialLinksJson {
  instagram?: string
  tiktok?: string
  line?: string
  facebook?: string
}

/** Mirrors contracts' shippingProfileSchema. */
export interface ShippingJson {
  freeOverMinor: number | null
  weightTiers: { uptoGrams: number; priceMinor: number }[]
  overweightMinor: number | null
}

/** Mirrors contracts' coverSchema; jsonb so the shape can grow without a migration. */
export interface CoverJson {
  effect: "bloom" | "none"
  showSubscribe: boolean
  navItems: string[]
  density: "auto" | "low" | "high"
}

/** Single-row table: everything the owner edits without a deploy. */
export const siteSettings = pgTable(
  "site_settings",
  {
    id: integer().primaryKey().default(1),
    announcementItems: jsonb().$type<string[]>().notNull().default([]),
    announcementActive: boolean().notNull().default(false),
    brandName: text().notNull().default("ARTHEN"),
    tagline: text(),
    contactEmail: text(),
    contactPhone: text(),
    contactAddress: text(),
    socialLinks: jsonb().$type<SocialLinksJson>().notNull().default({}),
    defaultSeoTitle: text(),
    defaultSeoDescription: text(),
    ogImageR2Key: text(),
    shippingNote: text(),
    dbdBadgeR2Key: text(),
    dbdBadgeUrl: text(),
    listingViews: jsonb()
      .$type<ListingViewJson[]>()
      .notNull()
      .default([
        { label: "all", sort: "featured", featuredOnly: false },
        { label: "popular", sort: "featured", featuredOnly: true },
      ]),
    // ── The cover ───────────────────────────────────────────────────
    // The homepage, which is one screen and nothing else. This used to be a
    // row in a ten-type `home_sections` builder; nine of those types were
    // never placed on any route, so the builder went and these stayed.
    cover: jsonb()
      .$type<CoverJson>()
      .notNull()
      .default({
        effect: "bloom",
        showSubscribe: true,
        navItems: ["shop", "lookbook", "shipping", "contact"],
        density: "auto",
      }),
    // ── Shipping profile ────────────────────────────────────────────
    // Free-over threshold and weight tiers. Empty tiers = the per-product
    // flat rate that has always applied. See contracts shippingProfileSchema.
    shipping: jsonb().$type<ShippingJson>().notNull().default({
      freeOverMinor: null,
      weightTiers: [],
      overweightMinor: null,
    }),
    // ── Holding page ────────────────────────────────────────────────
    // Postgres is the source of truth; the API mirrors these into KV on every
    // save so the storefront middleware can shut the shop without a query.
    maintenanceActive: boolean().notNull().default(false),
    maintenanceHeading: text().notNull().default("ARTHEN"),
    maintenanceMessage: text().notNull().default("we are updating —"),
    maintenanceLogoR2Key: text(),
    /** 503 keeps indexed URLs while telling crawlers not to re-crawl yet. */
    maintenanceStatusCode: integer().notNull().default(503),
    /** Let customers who already ordered still pay and track. */
    maintenanceAllowOrders: boolean().notNull().default(false),
    /** bcrypt hash. Null means there is no way past the page at all. */
    maintenancePasswordHash: text(),
    /**
     * Value of the preview cookie. Rotated with the password so a changed
     * password ends every open preview; checked by the storefront against
     * the KV mirror, never against Postgres.
     */
    maintenancePreviewToken: text()
      .notNull()
      .default(sql`replace(gen_random_uuid()::text, '-', '')`),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  () => [
    check("site_settings_single_row", sql`id = 1`),
    check("site_settings_maintenance_status", sql`maintenance_status_code IN (200, 503)`),
  ],
)

/**
 * Dated lines shown on the holding page. While the shop is shut this is the
 * only thing a visitor can read, so keeping it current is what separates
 * "being worked on" from "abandoned".
 */
export const holdingNotes = pgTable(
  "holding_notes",
  {
    id: uuid().primaryKey().defaultRandom(),
    /** A calendar day — the reader only ever sees a date. */
    notedOn: date().notNull(),
    body: text().notNull(),
    isPublished: boolean().notNull().default(true),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("holding_notes_noted_on_idx").on(t.notedOn.desc())],
)

export const faqItems = pgTable("faq_items", {
  id: uuid().primaryKey().defaultRandom(),
  question: text().notNull(),
  answer: text().notNull(),
  position: integer().notNull().default(0),
  isActive: boolean().notNull().default(true),
})

/** Policies and About live here so admin edits them without a deploy. */
export const pages = pgTable("pages", {
  id: uuid().primaryKey().defaultRandom(),
  slug: text().notNull().unique(),
  title: text().notNull(),
  body: text().notNull().default(""), // markdown
  isPublished: boolean().notNull().default(false),
  /** Scheduled go-live. Null means now; `isPublished` still has to be on. */
  publishAt: timestamp({ withTimezone: true }),
  seoTitle: text(),
  seoDescription: text(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
})

export const reviewSourceEnum = pgEnum("review_source", ["owner", "customer"])

/**
 * Owner-typed at launch so the social-proof section had data; customers now
 * add their own from the delivery email. Only `customer` rows feed the
 * AggregateRating markup — Google wants real ones.
 */
export const reviews = pgTable(
  "reviews",
  {
    id: uuid().primaryKey().defaultRandom(),
    authorName: text().notNull(),
    rating: integer().notNull(),
    title: text(),
    body: text().notNull(),
    productId: uuid().references(() => products.id, { onDelete: "set null" }),
    isFeatured: boolean().notNull().default(false),
    isPublished: boolean().notNull().default(false),
    source: reviewSourceEnum().notNull().default("owner"),
    /** The delivered order a customer review came from — one review per order. */
    orderId: uuid().references(() => orders.id, { onDelete: "set null" }),
    /** Who wrote it; never rendered. */
    email: text(),
    reviewedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("reviews_rating_range", sql`rating BETWEEN 1 AND 5`),
    uniqueIndex("reviews_order_id_unique").on(t.orderId).where(sql`order_id IS NOT NULL`),
    index("reviews_product_published_idx").on(t.productId).where(sql`is_published`),
  ],
)
