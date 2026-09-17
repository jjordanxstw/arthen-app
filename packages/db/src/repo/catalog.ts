import type {
  AvailabilityFilter,
  AvailabilityView,
  ProductCard,
  ProductDetail,
  ProductFacets,
  ProductImageView,
  ProductListQuery,
  VariantView,
} from "@arthen/contracts"
import { availabilityFilterSchema } from "@arthen/contracts"
import { AppError, availableUnits, money } from "@arthen/core"
import { and, asc, desc, eq, inArray, isNull, lte, or, sql } from "drizzle-orm"
import type { DbLike } from "../client"
import { collectionProducts, collections, productImages, products, variants } from "../schema"
import { getProductRating } from "./content"

type ProductRow = typeof products.$inferSelect
type VariantRow = typeof variants.$inferSelect
type ImageRow = typeof productImages.$inferSelect

const toImageView = (i: ImageRow): ProductImageView => ({
  key: i.r2Key,
  alt: i.alt,
  width: i.width,
  height: i.height,
  variantColor: i.variantColor,
})

const variantAvailability = (p: ProductRow, v: VariantRow): number | null =>
  availableUnits(p.sellingMode, {
    quota: v.quota,
    claimed: v.claimed,
    stock: v.stock,
    reserved: v.reserved,
  })

const toVariantView = (p: ProductRow, v: VariantRow): VariantView => {
  const available = variantAvailability(p, v)
  return {
    id: v.id,
    sku: v.sku,
    size: v.size,
    color: v.color,
    price: money(v.priceMinor ?? p.priceMinor, p.currency),
    available,
    isSoldOut: available !== null && available <= 0,
    isActive: v.isActive,
  }
}

const isProductSoldOut = (p: ProductRow, vs: VariantRow[]): boolean => {
  const active = vs.filter((v) => v.isActive)
  if (active.length === 0) return true
  return active.every((v) => {
    const available = variantAvailability(p, v)
    return available !== null && available <= 0
  })
}

function toCard(p: ProductRow, vs: VariantRow[], images: ImageRow[]): ProductCard {
  const generic = images.filter((i) => i.variantColor === null)
  const pool = generic.length > 0 ? generic : images
  return {
    slug: p.slug,
    name: p.name,
    subtitle: p.subtitle,
    price: money(p.priceMinor, p.currency),
    compareAt: p.compareAtMinor !== null ? money(p.compareAtMinor, p.currency) : null,
    sellingMode: p.sellingMode,
    isSoldOut: isProductSoldOut(p, vs),
    isFeatured: p.isFeatured,
    image: pool[0] ? toImageView(pool[0]) : null,
    hoverImage: pool[1] ? toImageView(pool[1]) : null,
  }
}

async function loadCatalog(db: DbLike, productIds: string[]) {
  if (productIds.length === 0) {
    return { variantRows: [] as VariantRow[], imageRows: [] as ImageRow[] }
  }
  const [variantRows, imageRows] = await Promise.all([
    db
      .select()
      .from(variants)
      .where(inArray(variants.productId, productIds))
      .orderBy(asc(variants.sortOrder)),
    db
      .select()
      .from(productImages)
      .where(inArray(productImages.productId, productIds))
      .orderBy(asc(productImages.sortOrder)),
  ])
  return { variantRows, imageRows }
}

/** A product with the rows it was built from kept beside it. The facets have
 *  to ask questions of the variants (which sizes can still be bought) and of
 *  the product row (how it sorts) long after the card has been assembled, and
 *  looking either back up by slug is how the sort used to go quadratic. */
interface ProductEntry {
  product: ProductRow
  variants: VariantRow[]
  card: ProductCard
}

/** OR within the facet; see availabilityFilterSchema for why these three are
 *  not a partition. Nothing ticked means no question asked. */
const matchesAvailability = (entry: ProductEntry, filters: AvailabilityFilter[]): boolean =>
  filters.length === 0 ||
  filters.some((filter) => {
    if (filter === "in_stock") return !entry.card.isSoldOut
    if (filter === "out_of_stock") return entry.card.isSoldOut
    return entry.card.sellingMode === "preorder"
  })

/** A size counts only while it can still be bought in — the rule the
 *  single-size filter has always used, kept deliberately. */
const hasSellableSize = (entry: ProductEntry, size: string): boolean =>
  entry.variants.some((v) => {
    if (v.size !== size || !v.isActive) return false
    const available = variantAvailability(entry.product, v)
    return available === null || available > 0
  })

const matchesSize = (entry: ProductEntry, sizes: string[]): boolean =>
  sizes.length === 0 || sizes.some((size) => hasSellableSize(entry, size))

/** The order the panel prints sizes in. variants.size is free text, so a size
 *  off this ladder is kept and sorted after it rather than dropped. */
const SIZE_ORDER = ["S", "M", "L", "XL", "XXL"]

const sizeVocabulary = (entries: ProductEntry[]): string[] => {
  const seen = new Set<string>()
  for (const entry of entries) {
    for (const v of entry.variants) if (v.isActive) seen.add(v.size)
  }
  return [...seen].sort((a, b) => {
    const ia = SIZE_ORDER.indexOf(a)
    const ib = SIZE_ORDER.indexOf(b)
    if (ia !== -1 && ib !== -1) return ia - ib
    if (ia !== -1) return -1
    if (ib !== -1) return 1
    return a.localeCompare(b)
  })
}

const bySort: Record<ProductListQuery["sort"], (a: ProductRow, b: ProductRow) => number> = {
  featured: (a, b) => Number(b.isFeatured) - Number(a.isFeatured) || a.sortOrder - b.sortOrder,
  newest: (a, b) =>
    (b.publishedAt?.getTime() ?? b.createdAt.getTime()) -
    (a.publishedAt?.getTime() ?? a.createdAt.getTime()),
  price_asc: (a, b) => a.priceMinor - b.priceMinor,
  price_desc: (a, b) => b.priceMinor - a.priceMinor,
}

/**
 * Public product listing. The catalog is deliberately small (≤ ~50 SKUs), so
 * load-then-assemble keeps availability filters exact without SQL gymnastics.
 */
export async function listProductCards(
  db: DbLike,
  query: ProductListQuery & { pageSize?: number },
): Promise<{
  items: ProductCard[]
  total: number
  page: number
  pageSize: number
  facets: ProductFacets
}> {
  const pageSize = query.pageSize ?? 24
  const conditions = [eq(products.status, "active" as const), liveNow(new Date())]
  if (query.q) {
    conditions.push(
      sql`to_tsvector('english', ${products.name} || ' ' || coalesce(${products.subtitle}, '') || ' ' || ${products.description}) @@ plainto_tsquery('english', ${query.q})`,
    )
  }

  let rows: ProductRow[]
  if (query.collection) {
    rows = (
      await db
        .select({ product: products })
        .from(products)
        .innerJoin(collectionProducts, eq(collectionProducts.productId, products.id))
        .innerJoin(collections, eq(collections.id, collectionProducts.collectionId))
        .where(and(...conditions, eq(collections.slug, query.collection)))
        .orderBy(asc(collectionProducts.sortOrder))
        .limit(500)
    ).map((r) => r.product)
  } else {
    rows = await db
      .select()
      .from(products)
      .where(and(...conditions))
      .orderBy(asc(products.sortOrder))
      .limit(500)
  }

  const { variantRows, imageRows } = await loadCatalog(
    db,
    rows.map((r) => r.id),
  )
  const variantsByProduct = groupBy(variantRows, (v) => v.productId)
  const imagesByProduct = groupBy(imageRows, (i) => i.productId)

  const entries: ProductEntry[] = rows.map((p) => {
    const vs = variantsByProduct.get(p.id) ?? []
    return { product: p, variants: vs, card: toCard(p, vs, imagesByProduct.get(p.id) ?? []) }
  })

  // q and collection were applied in SQL, before any card existed, and
  // `featured` is the owner's view rather than a shopper's filter — a scope
  // like the collection. So all three belong to every facet's population.
  const base = query.featured ? entries.filter((e) => e.card.isFeatured) : entries

  const availability = query.availability ?? []
  const sizes = query.size ?? []

  // Disjunctive faceting: each facet is counted with the OTHER facets applied
  // but not its own, so an unticked box still says what ticking it would add.
  // Count a facet against its own selection and ticking "M" drives every other
  // size to zero — the second box the visitor was reaching for is dead before
  // they get there, which defeats the point of a multi-select facet.
  const forAvailability = base.filter((e) => matchesSize(e, sizes))
  const forSize = base.filter((e) => matchesAvailability(e, availability))
  const matched = forAvailability.filter((e) => matchesAvailability(e, availability))

  // Counted before the slice: these describe the whole result, not the page.
  const facets: ProductFacets = {
    availability: availabilityFilterSchema.options.map((value) => ({
      value,
      count: forAvailability.filter((e) => matchesAvailability(e, [value])).length,
    })),
    // Vocabulary from `base`, not from `forSize`: a size that vanishes the
    // moment "sold out" is ticked takes the panel's rows with it. Zero counts
    // are kept for the same reason — the list must not reflow as it is used.
    size: sizeVocabulary(base).map((value) => ({
      value,
      count: forSize.filter((e) => hasSellableSize(e, value)).length,
    })),
  }

  // Sorted directly, rather than sorting the rows and then looking each card's
  // slug up in that order — which was quadratic. Same comparator over the same
  // incoming order, and Array#sort is stable, so ties resolve as they did.
  const cards = matched
    .slice()
    .sort((a, b) => bySort[query.sort](a.product, b.product))
    .map((e) => e.card)

  const total = cards.length
  const start = (query.page - 1) * pageSize
  return { items: cards.slice(start, start + pageSize), total, page: query.page, pageSize, facets }
}

/** Scheduled products stay hidden until their time; null means now. */
const liveNow = (now: Date) => or(isNull(products.publishAt), lte(products.publishAt, now))

export async function getProductDetail(db: DbLike, slug: string): Promise<ProductDetail | null> {
  const rows = await db
    .select()
    .from(products)
    .where(and(eq(products.slug, slug), eq(products.status, "active"), liveNow(new Date())))
    .limit(1)
  const p = rows[0]
  if (!p) return null
  const [{ variantRows, imageRows }, rating] = await Promise.all([
    loadCatalog(db, [p.id]),
    getProductRating(db, p.id),
  ])
  const now = new Date()
  const preorderIsOpen =
    p.sellingMode === "preorder" &&
    (!p.preorderOpensAt || now >= p.preorderOpensAt) &&
    (!p.preorderClosesAt || now <= p.preorderClosesAt)
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    subtitle: p.subtitle,
    description: p.description,
    story: p.story,
    material: p.material,
    careInstructions: p.careInstructions,
    sellingMode: p.sellingMode,
    price: money(p.priceMinor, p.currency),
    compareAt: p.compareAtMinor !== null ? money(p.compareAtMinor, p.currency) : null,
    shipping: money(p.shippingMinor, p.currency),
    sizeChart: p.sizeChart ?? null,
    preorder:
      p.sellingMode === "preorder"
        ? {
            opensAt: p.preorderOpensAt?.toISOString() ?? null,
            closesAt: p.preorderClosesAt?.toISOString() ?? null,
            estimatedShipDate: p.estimatedShipDate,
            minQuantity: p.minQuantity,
            totalClaimed: variantRows.reduce((acc, v) => acc + v.claimed, 0),
            isOpen: preorderIsOpen,
          }
        : null,
    images: imageRows.map(toImageView),
    variants: variantRows.filter((v) => v.isActive).map((v) => toVariantView(p, v)),
    seo: { title: p.seoTitle, description: p.seoDescription },
    rating,
  }
}

export async function getVariantAvailabilityView(
  db: DbLike,
  variantId: string,
): Promise<AvailabilityView | null> {
  const rows = await db
    .select({ variant: variants, product: products })
    .from(variants)
    .innerJoin(products, eq(products.id, variants.productId))
    .where(eq(variants.id, variantId))
    .limit(1)
  const row = rows[0]
  if (!row) return null
  const available = variantAvailability(row.product, row.variant)
  return {
    variantId,
    available,
    isSoldOut: !row.variant.isActive || (available !== null && available <= 0),
  }
}

/** Newest drop first — the lookbook opens on whichever comes back first. */
export async function listActiveCollections(db: DbLike) {
  return db
    .select()
    .from(collections)
    .where(eq(collections.isActive, true))
    .orderBy(desc(collections.releasedAt), asc(collections.sortOrder))
}

export async function getCollectionBySlug(db: DbLike, slug: string) {
  const rows = await db
    .select()
    .from(collections)
    .where(and(eq(collections.slug, slug), eq(collections.isActive, true)))
    .limit(1)
  return rows[0] ?? null
}

/** "You may also like": other active products, featured first. */
export async function relatedProducts(
  db: DbLike,
  excludeSlug: string,
  limit: number,
): Promise<ProductCard[]> {
  const { items } = await listProductCards(db, { sort: "featured", page: 1, pageSize: 100 })
  return items.filter((c) => c.slug !== excludeSlug).slice(0, limit)
}

export async function getCardsBySlugs(db: DbLike, slugs: string[]): Promise<ProductCard[]> {
  const { items } = await listProductCards(db, { sort: "featured", page: 1, pageSize: 500 })
  const bySlug = new Map(items.map((c) => [c.slug, c]))
  return slugs.flatMap((s) => {
    const card = bySlug.get(s)
    return card ? [card] : []
  })
}

export async function requireProduct(db: DbLike, id: string): Promise<ProductRow> {
  const rows = await db.select().from(products).where(eq(products.id, id)).limit(1)
  const row = rows[0]
  if (!row) throw new AppError("NOT_FOUND", "Product not found")
  return row
}

function groupBy<T, K>(rows: T[], key: (row: T) => K): Map<K, T[]> {
  const map = new Map<K, T[]>()
  for (const row of rows) {
    const k = key(row)
    const bucket = map.get(k)
    if (bucket) bucket.push(row)
    else map.set(k, [row])
  }
  return map
}
