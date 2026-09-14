import { sql } from "drizzle-orm"
import {
  boolean,
  check,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core"
import { products } from "./catalog"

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
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  () => [check("site_settings_single_row", sql`id = 1`)],
)

export const homeSectionTypeEnum = pgEnum("home_section_type", [
  "hero",
  "marquee",
  "product_grid",
  "editorial",
  "image_banner",
  "feature_row",
  "faq",
  "reviews",
  "newsletter",
  "gate",
])

/** Homepage is fully composable from admin; content shape per type lives in contracts. */
export const homeSections = pgTable("home_sections", {
  id: uuid().primaryKey().defaultRandom(),
  type: homeSectionTypeEnum().notNull(),
  position: integer().notNull().default(0),
  isActive: boolean().notNull().default(true),
  content: jsonb().$type<Record<string, unknown>>().notNull().default({}),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
})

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
  seoTitle: text(),
  seoDescription: text(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
})

/** Manually entered by admin at launch — the social-proof section needs data. */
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
    reviewedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  () => [check("reviews_rating_range", sql`rating BETWEEN 1 AND 5`)],
)
