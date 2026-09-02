import { z } from "zod"
import { moneySchema, slugSchema, uuidSchema } from "./common"

export const sellingModeSchema = z.enum(["preorder", "stocked"])
export type SellingModeDto = z.infer<typeof sellingModeSchema>

export const productStatusSchema = z.enum(["draft", "active", "archived"])

/** Tabular size chart stored in products.size_chart (jsonb). */
export const sizeChartSchema = z.object({
  columns: z.array(z.string().min(1)).min(2),
  rows: z
    .array(
      z.object({
        label: z.string().min(1), // "M"
        values: z.array(z.string()).min(1), // measurements matching columns[1..]
      }),
    )
    .min(1),
  note: z.string().optional(),
})
export type SizeChart = z.infer<typeof sizeChartSchema>

export const productImageViewSchema = z.object({
  key: z.string(),
  alt: z.string(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  blurhash: z.string().nullable(),
  variantColor: z.string().nullable(),
})
export type ProductImageView = z.infer<typeof productImageViewSchema>

export const variantViewSchema = z.object({
  id: uuidSchema,
  sku: z.string(),
  size: z.string(),
  color: z.string().nullable(),
  price: moneySchema,
  /** Units still available; null = unlimited (pre-order without quota). */
  available: z.number().int().nullable(),
  isSoldOut: z.boolean(),
  isActive: z.boolean(),
})
export type VariantView = z.infer<typeof variantViewSchema>

export const productCardSchema = z.object({
  slug: slugSchema,
  name: z.string(),
  subtitle: z.string().nullable(),
  price: moneySchema,
  compareAt: moneySchema.nullable(),
  sellingMode: sellingModeSchema,
  isSoldOut: z.boolean(),
  isFeatured: z.boolean(),
  image: productImageViewSchema.nullable(),
  hoverImage: productImageViewSchema.nullable(),
})
export type ProductCard = z.infer<typeof productCardSchema>

export const preorderInfoSchema = z.object({
  opensAt: z.iso.datetime({ offset: true }).nullable(),
  closesAt: z.iso.datetime({ offset: true }).nullable(),
  estimatedShipDate: z.iso.date().nullable(),
  minQuantity: z.number().int().nullable(),
  /** Units claimed across all sizes — drives the "X of N reserved" progress. */
  totalClaimed: z.number().int(),
  isOpen: z.boolean(),
})

export const productDetailSchema = z.object({
  id: uuidSchema,
  slug: slugSchema,
  name: z.string(),
  subtitle: z.string().nullable(),
  description: z.string(),
  story: z.string().nullable(),
  material: z.string().nullable(),
  careInstructions: z.string().nullable(),
  sellingMode: sellingModeSchema,
  price: moneySchema,
  compareAt: moneySchema.nullable(),
  shipping: moneySchema,
  sizeChart: sizeChartSchema.nullable(),
  preorder: preorderInfoSchema.nullable(),
  images: z.array(productImageViewSchema),
  variants: z.array(variantViewSchema),
  seo: z.object({ title: z.string().nullable(), description: z.string().nullable() }),
})
export type ProductDetail = z.infer<typeof productDetailSchema>

export const collectionViewSchema = z.object({
  slug: slugSchema,
  name: z.string(),
  description: z.string().nullable(),
  heroKey: z.string().nullable(),
  releasedAt: z.iso.date().nullable(),
  seo: z.object({ title: z.string().nullable(), description: z.string().nullable() }),
})
export type CollectionView = z.infer<typeof collectionViewSchema>

export const productSortSchema = z.enum(["featured", "newest", "price_asc", "price_desc"])
export type ProductSort = z.infer<typeof productSortSchema>

export const productListQuerySchema = z.object({
  collection: slugSchema.optional(),
  q: z.string().max(120).optional(),
  availability: z.enum(["in_stock", "all"]).optional(),
  size: z.string().max(10).optional(),
  /** Narrow to the featured slice — what the shop's "popular" view asks for.
   *  Arrives as a query string, so it is parsed rather than coerced: plain
   *  z.coerce.boolean() would read "false" as true. */
  featured: z
    .enum(["true", "false", "1", "0"])
    .transform((value) => value === "true" || value === "1")
    .optional(),
  sort: productSortSchema.default("featured"),
  page: z.coerce.number().int().min(1).default(1),
})
export type ProductListQuery = z.infer<typeof productListQuerySchema>

export const availabilityViewSchema = z.object({
  variantId: uuidSchema,
  available: z.number().int().nullable(),
  isSoldOut: z.boolean(),
})
export type AvailabilityView = z.infer<typeof availabilityViewSchema>
