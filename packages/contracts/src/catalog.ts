import { z } from "zod"
import { moneySchema, multiValue, slugSchema, uuidSchema } from "./common"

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
  /** Customer reviews only; null until there is one, so no markup claims a score from nothing. */
  rating: z.object({ average: z.number(), count: z.number().int() }).nullable(),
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

/**
 * The availability facet. Three independent questions rather than a partition:
 * whether a product is sold out and how it is sold are separate facts in the
 * schema, and a quota'd pre-order can be sold out like anything else. So the
 * values are OR'd and "preorder" deliberately overlaps the other two — it
 * answers "when does this ship", not "can I have it".
 *
 * The consequence to design around: the three counts do not sum to the total,
 * and ticking all three shows what ticking none shows. Which is exactly why
 * there is no "everything" option — an empty facet already means that.
 */
export const availabilityFilterSchema = z.enum(["in_stock", "out_of_stock", "preorder"])
export type AvailabilityFilter = z.infer<typeof availabilityFilterSchema>

const AVAILABILITY_VALUES: readonly string[] = availabilityFilterSchema.options
const isAvailabilityFilter = (value: string): value is AvailabilityFilter =>
  AVAILABILITY_VALUES.includes(value)

/** variants.size is free text, so the facet takes anything short and non-empty
 *  rather than a fixed ladder — the panel gets its vocabulary from the data. */
const isSizeValue = (value: string): value is string => value.length > 0 && value.length <= 10

export const productListQuerySchema = z.object({
  collection: slugSchema.optional(),
  q: z.string().max(120).optional(),
  /* Both facets stay .optional() rather than taking .default([]). This is the
     OUTPUT type, and a default would make the field required on it — which
     breaks every internal caller that builds a query literal without one
     (relatedProducts, getCardsBySlugs, resolveHomeSections). */
  availability: multiValue(isAvailabilityFilter),
  size: multiValue(isSizeValue),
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

export const facetBucketSchema = z.object({
  value: z.string(),
  count: z.number().int().nonnegative(),
})
export type FacetBucket = z.infer<typeof facetBucketSchema>

/** How many products each unticked box would bring in. Lists rather than a
 *  record: the order is the order the panel prints them in, and JSON keys have
 *  none worth relying on. */
export const productFacetsSchema = z.object({
  availability: z.array(facetBucketSchema.extend({ value: availabilityFilterSchema })),
  /** Every size the current shelf carries, zero counts kept — a row that
   *  disappears as you tick a box takes the next box you wanted with it. */
  size: z.array(facetBucketSchema),
})
export type ProductFacets = z.infer<typeof productFacetsSchema>

export const availabilityViewSchema = z.object({
  variantId: uuidSchema,
  available: z.number().int().nullable(),
  isSoldOut: z.boolean(),
})
export type AvailabilityView = z.infer<typeof availabilityViewSchema>
