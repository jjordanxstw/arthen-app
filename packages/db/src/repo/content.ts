import {
  DEFAULT_LISTING_VIEWS,
  type FaqItemView,
  type HomeSectionType,
  homeSectionContentSchemas,
  listingViewSchema,
  type PageView,
  type ResolvedHomeSection,
  type ReviewView,
  type SiteView,
} from "@arthen/contracts"
import { and, asc, desc, eq } from "drizzle-orm"
import { z } from "zod"
import type { DbLike } from "../client"
import { faqItems, homeSections, pages, reviews, siteSettings } from "../schema"
import type { ListingViewJson } from "../schema/content"
import { getCardsBySlugs, listProductCards } from "./catalog"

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
  }
}

/** The column is jsonb, so it is trusted only as far as its shape. */
function listingViewsFromRow(rows: ListingViewJson[]): SiteView["listingViews"] {
  const parsed = z.array(listingViewSchema).min(1).safeParse(rows)
  return parsed.success ? parsed.data : DEFAULT_LISTING_VIEWS
}

// ── Home sections ───────────────────────────────────────────────────

export async function listHomeSectionsAdmin(db: DbLike) {
  return db.select().from(homeSections).orderBy(asc(homeSections.position))
}

/**
 * Resolves every active section into a render-ready payload. A section whose
 * stored content fails its schema is skipped, never crashes the homepage.
 */
export async function resolveHomeSections(db: DbLike): Promise<ResolvedHomeSection[]> {
  const [sections, settings] = await Promise.all([
    db
      .select()
      .from(homeSections)
      .where(eq(homeSections.isActive, true))
      .orderBy(asc(homeSections.position)),
    getSiteSettings(db),
  ])

  const resolved: ResolvedHomeSection[] = []
  for (const section of sections) {
    const type = section.type as HomeSectionType
    const parsed = homeSectionContentSchemas[type]?.safeParse(section.content)
    if (!parsed?.success) continue
    const base = { id: section.id, position: section.position }

    switch (type) {
      case "marquee": {
        const content = parsed.data as { items?: string[] }
        const items =
          content.items && content.items.length > 0
            ? content.items
            : (settings?.announcementItems ?? [])
        if (items.length > 0) resolved.push({ ...base, type, items })
        break
      }
      case "product_grid": {
        const content = parsed.data as {
          title?: string
          collectionSlug?: string
          productSlugs?: string[]
          limit: number
        }
        const products = content.productSlugs?.length
          ? await getCardsBySlugs(db, content.productSlugs)
          : (
              await listProductCards(db, {
                sort: "featured",
                page: 1,
                pageSize: content.limit,
                ...(content.collectionSlug ? { collection: content.collectionSlug } : {}),
              })
            ).items
        resolved.push({
          ...base,
          type,
          title: content.title ?? null,
          products: products.slice(0, content.limit),
        })
        break
      }
      case "faq": {
        const content = parsed.data as { title?: string; limit?: number }
        const items = await listActiveFaq(db)
        resolved.push({
          ...base,
          type,
          content,
          items: items.slice(0, content.limit ?? items.length),
        })
        break
      }
      case "reviews": {
        const content = parsed.data as { title?: string; featuredOnly: boolean; limit: number }
        const { summary, items } = await listPublishedReviews(db, content.featuredOnly)
        resolved.push({ ...base, type, content, summary, reviews: items.slice(0, content.limit) })
        break
      }
      case "hero":
      case "editorial":
      case "image_banner":
      case "feature_row":
      case "newsletter":
      case "gate":
        resolved.push({ ...base, type, content: parsed.data } as ResolvedHomeSection)
        break
    }
  }
  return resolved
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
): Promise<{ summary: { average: number; count: number }; items: ReviewView[] }> {
  const all = await db
    .select()
    .from(reviews)
    .where(eq(reviews.isPublished, true))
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
    reviewedAt: r.reviewedAt.toISOString(),
  }))
  return { summary: { average, count }, items }
}

// ── Pages ───────────────────────────────────────────────────────────

export async function getPublishedPage(db: DbLike, slug: string): Promise<PageView | null> {
  const rows = await db
    .select()
    .from(pages)
    .where(and(eq(pages.slug, slug), eq(pages.isPublished, true)))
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
