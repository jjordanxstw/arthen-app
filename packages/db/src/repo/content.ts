import {
  type Cover,
  coverSchema,
  DEFAULT_COVER,
  DEFAULT_LISTING_VIEWS,
  type FaqItemView,
  listingViewSchema,
  type PageView,
  type ReviewView,
  type SiteView,
} from "@arthen/contracts"
import { and, asc, desc, eq, isNull, lte, or, sql } from "drizzle-orm"
import { z } from "zod"
import type { DbLike } from "../client"
import { faqItems, pages, reviews, siteSettings, variants } from "../schema"
import type { CoverJson, ListingViewJson } from "../schema/content"

// ── Site settings ───────────────────────────────────────────────────

export async function getSiteSettings(db: DbLike) {
  const rows = await db.select().from(siteSettings).where(eq(siteSettings.id, 1)).limit(1)
  const row = rows[0]
  if (row) return row
  // Defensive default if the seed has not run; the storefront must still render.
  const inserted = await db.insert(siteSettings).values({ id: 1 }).onConflictDoNothing().returning()
  return inserted[0] ?? (await db.select().from(siteSettings).where(eq(siteSettings.id, 1)))[0]
}

export function toSiteView(
  row: NonNullable<Awaited<ReturnType<typeof getSiteSettings>>>,
): SiteView {
  return {
    brandName: row.brandName,
    tagline: row.tagline,
    announcement: { active: row.announcementActive, items: row.announcementItems },
    contact: { email: row.contactEmail, phone: row.contactPhone, address: row.contactAddress },
    socialLinks: row.socialLinks,
    seo: {
      title: row.defaultSeoTitle,
      description: row.defaultSeoDescription,
      ogImageKey: row.ogImageR2Key,
    },
    shippingNote: row.shippingNote,
    dbdBadge:
      row.dbdBadgeR2Key && row.dbdBadgeUrl
        ? { imageKey: row.dbdBadgeR2Key, href: row.dbdBadgeUrl }
        : null,
    nav: [
      { label: "Shop", href: "/collections/all" },
      { label: "About", href: "/pages/about" },
      { label: "Order Tracking", href: "/order" },
    ],
    // A row saved before the column existed, or emptied by hand, would leave
    // the shop with a dropdown that lists nothing — fall back instead.
    listingViews:
      row.listingViews.length > 0 ? listingViewsFromRow(row.listingViews) : DEFAULT_LISTING_VIEWS,
    cover: coverFromRow(row.cover),
  }
}

/** The column is jsonb, so it is trusted only as far as its shape. */
function listingViewsFromRow(rows: ListingViewJson[]): SiteView["listingViews"] {
  const parsed = z.array(listingViewSchema).min(1).safeParse(rows)
  return parsed.success ? parsed.data : DEFAULT_LISTING_VIEWS
}

/**
 * Same deal for the cover. A homepage that failed to parse would render as
 * nothing at all, so an unreadable value falls back to the default screen
 * rather than a blank one.
 */
function coverFromRow(value: CoverJson): Cover {
  const parsed = coverSchema.safeParse(value)
  return parsed.success ? parsed.data : DEFAULT_COVER
}

// ── FAQ ─────────────────────────────────────────────────────────────

export async function listActiveFaq(db: DbLike): Promise<FaqItemView[]> {
  const rows = await db
    .select()
    .from(faqItems)
    .where(eq(faqItems.isActive, true))
    .orderBy(asc(faqItems.position))
  return rows.map((r) => ({ id: r.id, question: r.question, answer: r.answer }))
}

// ── Reviews ─────────────────────────────────────────────────────────

export async function listPublishedReviews(
  db: DbLike,
  featuredOnly: boolean,
  productId?: string,
): Promise<{ summary: { average: number; count: number }; items: ReviewView[] }> {
  const all = await db
    .select()
    .from(reviews)
    .where(
      productId
        ? and(eq(reviews.isPublished, true), eq(reviews.productId, productId))
        : eq(reviews.isPublished, true),
    )
    .orderBy(desc(reviews.reviewedAt))
  const count = all.length
  const average =
    count === 0 ? 0 : Math.round((all.reduce((acc, r) => acc + r.rating, 0) / count) * 10) / 10
  const items = (featuredOnly ? all.filter((r) => r.isFeatured) : all).map((r) => ({
    id: r.id,
    authorName: r.authorName,
    rating: r.rating,
    title: r.title,
    body: r.body,
    isFeatured: r.isFeatured,
    source: r.source,
    reviewedAt: r.reviewedAt.toISOString(),
  }))
  return { summary: { average, count }, items }
}

/**
 * The number that goes into AggregateRating — customer reviews only, because
 * Google requires ratings to come from real buyers and the owner-typed rows
 * are testimonials, not ratings. Null when there are none, so the markup is
 * simply absent rather than claiming a 5.0 from zero votes.
 */
export async function getProductRating(
  db: DbLike,
  productId: string,
): Promise<{ average: number; count: number } | null> {
  const rows = await db
    .select({ rating: reviews.rating })
    .from(reviews)
    .where(
      and(
        eq(reviews.productId, productId),
        eq(reviews.isPublished, true),
        eq(reviews.source, "customer"),
      ),
    )
  if (rows.length === 0) return null
  const average = Math.round((rows.reduce((a, r) => a + r.rating, 0) / rows.length) * 10) / 10
  return { average, count: rows.length }
}

export async function reviewExistsForOrder(db: DbLike, orderId: string): Promise<boolean> {
  const rows = await db
    .select({ id: reviews.id })
    .from(reviews)
    .where(eq(reviews.orderId, orderId))
    .limit(1)
  return rows.length > 0
}

/** Lands unpublished: the owner approves it from Reviews before it shows. */
export async function createCustomerReview(
  db: DbLike,
  input: {
    orderId: string
    email: string
    variantId: string | null
    authorName: string
    rating: number
    title: string | null
    body: string
  },
) {
  const { variantId, ...rest } = input
  const variant = variantId
    ? (
        await db
          .select({ productId: variants.productId })
          .from(variants)
          .where(eq(variants.id, variantId))
          .limit(1)
      )[0]
    : undefined
  const rows = await db
    .insert(reviews)
    .values({
      ...rest,
      productId: variant?.productId ?? null,
      source: "customer",
      isPublished: false,
      isFeatured: false,
    })
    .returning()
  return rows[0]
}

// ── Pages ───────────────────────────────────────────────────────────

/** Scheduled pages stay hidden until their time; null means now. */
const pageLiveNow = () => or(isNull(pages.publishAt), lte(pages.publishAt, sql`now()`))

/** Slugs for the sitemap — every published page, not just the ones we remember. */
export async function listPublishedPages(db: DbLike) {
  return db
    .select({ slug: pages.slug, updatedAt: pages.updatedAt })
    .from(pages)
    .where(and(eq(pages.isPublished, true), pageLiveNow()))
    .orderBy(asc(pages.slug))
}

export async function getPublishedPage(db: DbLike, slug: string): Promise<PageView | null> {
  const rows = await db
    .select()
    .from(pages)
    .where(and(eq(pages.slug, slug), eq(pages.isPublished, true), pageLiveNow()))
    .limit(1)
  const row = rows[0]
  if (!row) return null
  return {
    slug: row.slug,
    title: row.title,
    body: row.body,
    seo: { title: row.seoTitle, description: row.seoDescription },
  }
}
