import type { SizeChart } from "@arthen/contracts"
import { sql } from "drizzle-orm"
import {
  boolean,
  char,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core"

export const sellingModeEnum = pgEnum("selling_mode", ["preorder", "stocked"])
export const productStatusEnum = pgEnum("product_status", ["draft", "active", "archived"])

export const products = pgTable(
  "products",
  {
    id: uuid().primaryKey().defaultRandom(),
    slug: text().notNull().unique(),
    name: text().notNull(),
    subtitle: text(),
    description: text().notNull().default(""),
    story: text(),
    material: text(),
    careInstructions: text(),
    sellingMode: sellingModeEnum().notNull().default("preorder"),
    status: productStatusEnum().notNull().default("draft"),
    currency: char({ length: 3 }).notNull().default("THB"),
    priceMinor: integer().notNull(),
    compareAtMinor: integer(),
    shippingMinor: integer().notNull().default(5000),
    sizeChart: jsonb().$type<SizeChart>(),
    preorderOpensAt: timestamp({ withTimezone: true }),
    preorderClosesAt: timestamp({ withTimezone: true }),
    estimatedShipDate: date(),
    minQuantity: integer(),
    sortOrder: integer().notNull().default(0),
    isFeatured: boolean().notNull().default(false),
    seoTitle: text(),
    seoDescription: text(),
    publishedAt: timestamp({ withTimezone: true }),
    /** Scheduled go-live. Null means now; `status` still has to be active. */
    publishAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Mirrors the expression in repo/catalog.ts `listProductCards`. Without a
    // matching index every `?q=` search sequentially scans and re-tokenises the
    // whole catalog.
    index("products_search_idx").using(
      "gin",
      sql`to_tsvector('english', ${t.name} || ' ' || coalesce(${t.subtitle}, '') || ' ' || ${t.description})`,
    ),
  ],
)

/**
 * Both inventory modes live here from day one: quota/claimed drive pre-orders,
 * stock/reserved drive stocked selling. Checks make illegal states unrepresentable.
 */
export const variants = pgTable(
  "variants",
  {
    id: uuid().primaryKey().defaultRandom(),
    productId: uuid()
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    sku: text().notNull().unique(),
    size: text().notNull(),
    color: text(),
    priceMinor: integer(), // null = inherit product price
    quota: integer(), // null = unlimited pre-order
    claimed: integer().notNull().default(0),
    stock: integer().notNull().default(0),
    reserved: integer().notNull().default(0),
    weightGrams: integer().notNull().default(400),
    isActive: boolean().notNull().default(true),
    sortOrder: integer().notNull().default(0),
  },
  (t) => [
    unique("variants_product_size_color_unique")
      .on(t.productId, t.size, t.color)
      .nullsNotDistinct(),
    check("variants_claimed_non_negative", sql`claimed >= 0`),
    check("variants_stock_non_negative", sql`stock >= 0`),
    check("variants_reserved_non_negative", sql`reserved >= 0`),
    check("variants_reserved_lte_stock", sql`reserved <= stock`),
    check("variants_claimed_lte_quota", sql`quota IS NULL OR claimed <= quota`),
    index("variants_product_idx").on(t.productId),
  ],
)

export const productImages = pgTable(
  "product_images",
  {
    id: uuid().primaryKey().defaultRandom(),
    productId: uuid()
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    r2Key: text().notNull(),
    alt: text().notNull().default(""),
    width: integer().notNull(),
    height: integer().notNull(),
    /** When set, the image shows only for that colourway. */
    variantColor: text(),
    sortOrder: integer().notNull().default(0),
  },
  (t) => [index("product_images_product_idx").on(t.productId, t.sortOrder)],
)

export const collections = pgTable("collections", {
  id: uuid().primaryKey().defaultRandom(),
  slug: text().notNull().unique(),
  name: text().notNull(),
  description: text(),
  heroR2Key: text(),
  /** When the drop went out. Shown beside the name in the lookbook switcher. */
  releasedAt: date(),
  isActive: boolean().notNull().default(true),
  sortOrder: integer().notNull().default(0),
  seoTitle: text(),
  seoDescription: text(),
})

export const collectionProducts = pgTable(
  "collection_products",
  {
    collectionId: uuid()
      .notNull()
      .references(() => collections.id, { onDelete: "cascade" }),
    productId: uuid()
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    sortOrder: integer().notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.collectionId, t.productId] })],
)
