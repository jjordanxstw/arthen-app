import type {
  AvailabilityView,
  ProductCard,
  ProductDetail,
  ProductImageView,
  ProductListQuery,
  VariantView,
} from "@arthen/contracts"
import { AppError, availableUnits, money } from "@arthen/core"
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm"
import type { DbLike } from "../client"
import { collectionProducts, collections, productImages, products, variants } from "../schema"

type ProductRow = typeof products.$inferSelect
type VariantRow = typeof variants.$inferSelect
type ImageRow = typeof productImages.$inferSelect

const toImageView = (i: ImageRow): ProductImageView => ({
  key: i.r2Key,
  alt: i.alt,
  width: i.width,
  height: i.height,
  blurhash: i.blurhash,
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
): Promise<{ items: ProductCard[]; total: number; page: number; pageSize: number }> {
  const pageSize = query.pageSize ?? 24
  const conditions = [eq(products.status, "active" as const)]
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

  let cards = rows.map((p) =>
    toCard(p, variantsByProduct.get(p.id) ?? [], imagesByProduct.get(p.id) ?? []),
  )

  if (query.availability === "in_stock") {
    cards = cards.filter((c) => !c.isSoldOut)
  }
  if (query.featured) {
    cards = cards.filter((c) => c.isFeatured)
  }
  if (query.size) {
    const size = query.size
    const okProducts = new Set(
      rows
        .filter((p) =>
          (variantsByProduct.get(p.id) ?? []).some((v) => {
            if (v.size !== size || !v.isActive) return false
            const available = variantAvailability(p, v)
            return available === null || available > 0
          }),
        )
        .map((p) => p.slug),
    )
    cards = cards.filter((c) => okProducts.has(c.slug))
  }

  const sorted = rows
    .slice()
    .sort(bySort[query.sort])
    .map((p) => p.slug)
  cards.sort((a, b) => sorted.indexOf(a.slug) - sorted.indexOf(b.slug))

  const total = cards.length
  const start = (query.page - 1) * pageSize
  return { items: cards.slice(start, start + pageSize), total, page: query.page, pageSize }
}

export async function getProductDetail(db: DbLike, slug: string): Promise<ProductDetail | null> {
  const rows = await db
    .select()
    .from(products)
    .where(and(eq(products.slug, slug), eq(products.status, "active")))
    .limit(1)
  const p = rows[0]
  if (!p) return null
  const { variantRows, imageRows } = await loadCatalog(db, [p.id])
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
