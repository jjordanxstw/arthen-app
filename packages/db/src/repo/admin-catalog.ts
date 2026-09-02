import { AppError } from "@arthen/core"
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm"
import type { Db, DbLike } from "../client"
import {
  collectionProducts,
  collections,
  faqItems,
  homeSections,
  pages,
  productImages,
  products,
  reviews,
  siteSettings,
  variants,
} from "../schema"
import type {
  CollectionUpsert,
  HomeSectionUpsert,
  ProductImageUpsert,
  ProductUpsert,
  VariantUpsert,
} from "./admin-types"

// ── Products ────────────────────────────────────────────────────────

const productValues = (input: ProductUpsert) => ({
  slug: input.slug,
  name: input.name,
  subtitle: input.subtitle,
  description: input.description,
  story: input.story,
  material: input.material,
  careInstructions: input.careInstructions,
  sellingMode: input.sellingMode,
  status: input.status,
  currency: input.currency,
  priceMinor: input.priceMinor,
  compareAtMinor: input.compareAtMinor,
  shippingMinor: input.shippingMinor,
  sizeChart: input.sizeChart,
  preorderOpensAt: input.preorderOpensAt ? new Date(input.preorderOpensAt) : null,
  preorderClosesAt: input.preorderClosesAt ? new Date(input.preorderClosesAt) : null,
  estimatedShipDate: input.estimatedShipDate,
  minQuantity: input.minQuantity,
  sortOrder: input.sortOrder,
  isFeatured: input.isFeatured,
  seoTitle: input.seoTitle,
  seoDescription: input.seoDescription,
  updatedAt: new Date(),
})

export async function listProductsAdmin(db: DbLike) {
  const rows = await db.select().from(products).orderBy(asc(products.sortOrder))
  const ids = rows.map((r) => r.id)
  const variantRows =
    ids.length > 0
      ? await db
          .select()
          .from(variants)
          .where(inArray(variants.productId, ids))
          .orderBy(asc(variants.sortOrder))
      : []
  const imageRows =
    ids.length > 0
      ? await db
          .select()
          .from(productImages)
          .where(inArray(productImages.productId, ids))
          .orderBy(asc(productImages.sortOrder))
      : []
  return rows.map((product) => ({
    product,
    variants: variantRows.filter((v) => v.productId === product.id),
    images: imageRows.filter((i) => i.productId === product.id),
  }))
}

export async function getProductAdmin(db: DbLike, id: string) {
  const rows = await db.select().from(products).where(eq(products.id, id)).limit(1)
  const product = rows[0]
  if (!product) throw new AppError("NOT_FOUND", "Product not found")
  const [variantRows, imageRows] = await Promise.all([
    db.select().from(variants).where(eq(variants.productId, id)).orderBy(asc(variants.sortOrder)),
    db
      .select()
      .from(productImages)
      .where(eq(productImages.productId, id))
      .orderBy(asc(productImages.sortOrder)),
  ])
  return { product, variants: variantRows, images: imageRows }
}

export async function createProduct(db: Db, input: ProductUpsert) {
  const rows = await db
    .insert(products)
    .values({
      ...productValues(input),
      publishedAt: input.status === "active" ? new Date() : null,
    })
    .returning()
  const row = rows[0]
  if (!row) throw new AppError("INTERNAL", "Product insert failed")
  return row
}

export async function updateProduct(db: Db, id: string, input: ProductUpsert) {
  const rows = await db
    .update(products)
    .set(productValues(input))
    .where(eq(products.id, id))
    .returning()
  const row = rows[0]
  if (!row) throw new AppError("NOT_FOUND", "Product not found")
  return row
}

export async function setProductStatus(
  db: Db,
  id: string,
  status: "draft" | "active" | "archived",
) {
  const rows = await db
    .update(products)
    .set({
      status,
      updatedAt: new Date(),
      ...(status === "active" ? { publishedAt: new Date() } : {}),
    })
    .where(eq(products.id, id))
    .returning()
  const row = rows[0]
  if (!row) throw new AppError("NOT_FOUND", "Product not found")
  return row
}

/** Duplicate as a draft with copied variants (zero counters) and images. */
export async function duplicateProduct(db: Db, id: string) {
  return db.transaction(async (tx) => {
    const { product, variants: vs, images } = await getProductAdmin(tx, id)
    const copyRows = await tx
      .insert(products)
      .values({
        ...product,
        id: undefined,
        slug: `${product.slug}-copy-${Date.now().toString(36)}`,
        name: `${product.name} (copy)`,
        status: "draft",
        publishedAt: null,
        createdAt: undefined,
        updatedAt: undefined,
      })
      .returning()
    const copy = copyRows[0]
    if (!copy) throw new AppError("INTERNAL", "Duplicate failed")
    if (vs.length > 0) {
      await tx.insert(variants).values(
        vs.map((v) => ({
          ...v,
          id: undefined,
          productId: copy.id,
          sku: `${v.sku}-COPY-${Date.now().toString(36).toUpperCase()}`,
          claimed: 0,
          stock: 0,
          reserved: 0,
        })),
      )
    }
    if (images.length > 0) {
      await tx
        .insert(productImages)
        .values(images.map((i) => ({ ...i, id: undefined, productId: copy.id })))
    }
    return copy
  })
}

export async function reorderProducts(db: Db, ids: string[]) {
  await db.transaction(async (tx) => {
    for (const [index, id] of ids.entries()) {
      await tx.update(products).set({ sortOrder: index }).where(eq(products.id, id))
    }
  })
}

// ── Variants ────────────────────────────────────────────────────────

export async function createVariant(db: Db, productId: string, input: VariantUpsert) {
  const rows = await db
    .insert(variants)
    .values({ ...input, productId })
    .returning()
  return rows[0]
}

export async function updateVariant(db: Db, id: string, input: VariantUpsert) {
  const rows = await db
    .update(variants)
    .set({
      sku: input.sku,
      size: input.size,
      color: input.color,
      priceMinor: input.priceMinor,
      quota: input.quota,
      stock: input.stock,
      weightGrams: input.weightGrams,
      isActive: input.isActive,
      sortOrder: input.sortOrder,
    })
    .where(eq(variants.id, id))
    .returning()
  const row = rows[0]
  if (!row) throw new AppError("NOT_FOUND", "Variant not found")
  return row
}

export async function bulkUpdateVariants(
  db: Db,
  updates: {
    id: string
    quota?: number | null
    stock?: number
    priceMinor?: number | null
    isActive?: boolean
  }[],
) {
  return db.transaction(async (tx) => {
    for (const update of updates) {
      const { id, ...patch } = update
      if (Object.keys(patch).length === 0) continue
      const rows = await tx.update(variants).set(patch).where(eq(variants.id, id)).returning()
      if (rows.length === 0) throw new AppError("NOT_FOUND", `Variant ${id} not found`)
    }
  })
}

export async function deleteVariant(db: Db, id: string) {
  const used = await db.execute<{ count: number }>(
    sql`SELECT count(*)::int AS count FROM order_items WHERE variant_id = ${id}`,
  )
  if ((used[0]?.count ?? 0) > 0) {
    throw new AppError("VALIDATION_ERROR", "Variant has orders — deactivate it instead of deleting")
  }
  await db.delete(variants).where(eq(variants.id, id))
}

// ── Product images ──────────────────────────────────────────────────

/** Replace-all keeps ordering trivial: the array position is the sort order. */
export async function replaceProductImages(
  db: Db,
  productId: string,
  images: ProductImageUpsert[],
) {
  return db.transaction(async (tx) => {
    await tx.delete(productImages).where(eq(productImages.productId, productId))
    if (images.length > 0) {
      await tx.insert(productImages).values(
        images.map((image, index) => ({
          productId,
          r2Key: image.key,
          alt: image.alt,
          width: image.width,
          height: image.height,
          blurhash: image.blurhash,
          variantColor: image.variantColor,
          sortOrder: index,
        })),
      )
    }
  })
}

// ── Collections ─────────────────────────────────────────────────────

export async function listCollectionsAdmin(db: DbLike) {
  const rows = await db.select().from(collections).orderBy(asc(collections.sortOrder))
  const links = await db
    .select()
    .from(collectionProducts)
    .orderBy(asc(collectionProducts.sortOrder))
  return rows.map((collection) => ({
    collection,
    productIds: links.filter((l) => l.collectionId === collection.id).map((l) => l.productId),
  }))
}

export async function createCollection(db: Db, input: CollectionUpsert) {
  const rows = await db
    .insert(collections)
    .values({
      slug: input.slug,
      name: input.name,
      description: input.description,
      heroR2Key: input.heroKey,
      releasedAt: input.releasedAt,
      isActive: input.isActive,
      sortOrder: input.sortOrder,
      seoTitle: input.seoTitle,
      seoDescription: input.seoDescription,
    })
    .returning()
  return rows[0]
}

export async function updateCollection(db: Db, id: string, input: CollectionUpsert) {
  const rows = await db
    .update(collections)
    .set({
      slug: input.slug,
      name: input.name,
      description: input.description,
      heroR2Key: input.heroKey,
      releasedAt: input.releasedAt,
      isActive: input.isActive,
      sortOrder: input.sortOrder,
      seoTitle: input.seoTitle,
      seoDescription: input.seoDescription,
    })
    .where(eq(collections.id, id))
    .returning()
  const row = rows[0]
  if (!row) throw new AppError("NOT_FOUND", "Collection not found")
  return row
}

export async function deleteCollection(db: Db, id: string) {
  await db.delete(collections).where(eq(collections.id, id))
}

export async function setCollectionProducts(db: Db, collectionId: string, productIds: string[]) {
  return db.transaction(async (tx) => {
    await tx.delete(collectionProducts).where(eq(collectionProducts.collectionId, collectionId))
    if (productIds.length > 0) {
      await tx
        .insert(collectionProducts)
        .values(
          productIds.map((productId, index) => ({ collectionId, productId, sortOrder: index })),
        )
    }
  })
}

// ── Home sections / pages / faq / reviews / settings ────────────────

export async function createHomeSection(db: Db, input: HomeSectionUpsert) {
  const maxRows = await db
    .select({ max: sql<number>`coalesce(max(position), -1)::int` })
    .from(homeSections)
  const rows = await db
    .insert(homeSections)
    .values({
      type: input.type,
      content: input.content as Record<string, unknown>,
      isActive: input.isActive,
      position: (maxRows[0]?.max ?? -1) + 1,
      updatedAt: new Date(),
    })
    .returning()
  return rows[0]
}

export async function updateHomeSection(db: Db, id: string, input: HomeSectionUpsert) {
  const rows = await db
    .update(homeSections)
    .set({
      type: input.type,
      content: input.content as Record<string, unknown>,
      isActive: input.isActive,
      updatedAt: new Date(),
    })
    .where(eq(homeSections.id, id))
    .returning()
  const row = rows[0]
  if (!row) throw new AppError("NOT_FOUND", "Home section not found")
  return row
}

export async function deleteHomeSection(db: Db, id: string) {
  await db.delete(homeSections).where(eq(homeSections.id, id))
}

export async function reorderHomeSections(db: Db, ids: string[]) {
  await db.transaction(async (tx) => {
    for (const [index, id] of ids.entries()) {
      await tx
        .update(homeSections)
        .set({ position: index, updatedAt: new Date() })
        .where(eq(homeSections.id, id))
    }
  })
}

export async function listPagesAdmin(db: DbLike) {
  return db.select().from(pages).orderBy(asc(pages.slug))
}

export async function upsertPage(
  db: Db,
  input: {
    slug: string
    title: string
    body: string
    isPublished: boolean
    seoTitle: string | null
    seoDescription: string | null
  },
  id?: string,
) {
  if (id) {
    const rows = await db
      .update(pages)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(pages.id, id))
      .returning()
    const row = rows[0]
    if (!row) throw new AppError("NOT_FOUND", "Page not found")
    return row
  }
  const rows = await db
    .insert(pages)
    .values({ ...input, updatedAt: new Date() })
    .returning()
  return rows[0]
}

export async function deletePage(db: Db, id: string) {
  await db.delete(pages).where(eq(pages.id, id))
}

export async function listFaqAdmin(db: DbLike) {
  return db.select().from(faqItems).orderBy(asc(faqItems.position))
}

export async function upsertFaq(
  db: Db,
  input: { question: string; answer: string; position: number; isActive: boolean },
  id?: string,
) {
  if (id) {
    const rows = await db.update(faqItems).set(input).where(eq(faqItems.id, id)).returning()
    const row = rows[0]
    if (!row) throw new AppError("NOT_FOUND", "FAQ item not found")
    return row
  }
  const rows = await db.insert(faqItems).values(input).returning()
  return rows[0]
}

export async function deleteFaq(db: Db, id: string) {
  await db.delete(faqItems).where(eq(faqItems.id, id))
}

export async function reorderFaq(db: Db, ids: string[]) {
  await db.transaction(async (tx) => {
    for (const [index, id] of ids.entries()) {
      await tx.update(faqItems).set({ position: index }).where(eq(faqItems.id, id))
    }
  })
}

export async function listReviewsAdmin(db: DbLike) {
  return db.select().from(reviews).orderBy(desc(reviews.reviewedAt))
}

export async function upsertReview(
  db: Db,
  input: {
    authorName: string
    rating: number
    title: string | null
    body: string
    productId: string | null
    isFeatured: boolean
    isPublished: boolean
    reviewedAt: string
  },
  id?: string,
) {
  const values = { ...input, reviewedAt: new Date(input.reviewedAt) }
  if (id) {
    const rows = await db.update(reviews).set(values).where(eq(reviews.id, id)).returning()
    const row = rows[0]
    if (!row) throw new AppError("NOT_FOUND", "Review not found")
    return row
  }
  const rows = await db.insert(reviews).values(values).returning()
  return rows[0]
}

export async function deleteReview(db: Db, id: string) {
  await db.delete(reviews).where(eq(reviews.id, id))
}

export async function updateSiteSettings(db: Db, patch: Record<string, unknown>) {
  const mapped: Record<string, unknown> = {}
  const columnByKey: Record<string, keyof typeof siteSettings.$inferInsert> = {
    announcementItems: "announcementItems",
    announcementActive: "announcementActive",
    brandName: "brandName",
    tagline: "tagline",
    contactEmail: "contactEmail",
    contactPhone: "contactPhone",
    contactAddress: "contactAddress",
    socialLinks: "socialLinks",
    defaultSeoTitle: "defaultSeoTitle",
    defaultSeoDescription: "defaultSeoDescription",
    ogImageKey: "ogImageR2Key",
    shippingNote: "shippingNote",
    dbdBadgeKey: "dbdBadgeR2Key",
    dbdBadgeUrl: "dbdBadgeUrl",
    listingViews: "listingViews",
  }
  for (const [key, value] of Object.entries(patch)) {
    const column = columnByKey[key]
    if (column && value !== undefined) mapped[column] = value
  }
  const rows = await db
    .update(siteSettings)
    .set({ ...mapped, updatedAt: new Date() })
    .where(eq(siteSettings.id, 1))
    .returning()
  return rows[0]
}

// Re-exported for convenience in the API layer.
export { and, eq }
