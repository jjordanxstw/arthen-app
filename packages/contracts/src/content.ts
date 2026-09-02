import { z } from "zod"
import { productSortSchema } from "./catalog"
import { slugSchema, uuidSchema } from "./common"

// ── Home section content shapes (jsonb) ─────────────────────────────
// One schema per home_sections.type. The admin builder renders a form from
// these; the storefront renderer consumes the resolved view.

export const FEATURE_ICONS = ["shipping", "quality", "returns", "secure", "chat", "star"] as const
export const featureIconSchema = z.enum(FEATURE_ICONS)

export const heroContentSchema = z.object({
  imageKey: z.string().min(1),
  heading: z.string().max(120).optional(),
  subheading: z.string().max(240).optional(),
  ctaLabel: z.string().max(60).optional(),
  ctaHref: z.string().max(300).optional(),
})

export const marqueeContentSchema = z.object({
  /** Empty = fall back to site_settings.announcement_items. */
  items: z.array(z.string().min(1).max(160)).max(10).optional(),
})

export const productGridContentSchema = z.object({
  title: z.string().max(120).optional(),
  /** Pick one source; both empty = featured/active products. */
  collectionSlug: slugSchema.optional(),
  productSlugs: z.array(slugSchema).max(24).optional(),
  limit: z.number().int().min(1).max(24).default(8),
})

export const editorialContentSchema = z.object({
  heading: z.string().max(160).optional(),
  body: z.string().min(1).max(4000),
  ctaLabel: z.string().max(60).optional(),
  ctaHref: z.string().max(300).optional(),
})

export const imageBannerContentSchema = z.object({
  imageKey: z.string().min(1),
  caption: z.string().max(240).optional(),
  href: z.string().max(300).optional(),
})

export const featureRowContentSchema = z.object({
  items: z
    .array(
      z.object({
        icon: featureIconSchema,
        label: z.string().min(1).max(80),
        description: z.string().max(200).optional(),
      }),
    )
    .min(2)
    .max(4),
})

export const faqContentSchema = z.object({
  title: z.string().max(120).optional(),
  limit: z.number().int().min(1).max(20).optional(),
})

export const reviewsContentSchema = z.object({
  title: z.string().max(120).optional(),
  featuredOnly: z.boolean().default(true),
  limit: z.number().int().min(1).max(12).default(6),
})

export const newsletterContentSchema = z.object({
  heading: z.string().max(120).optional(),
  subheading: z.string().max(240).optional(),
})

/**
 * Full-viewport intro panel; the section's isActive is the owner toggle.
 * The gate used to run an interactive cloth, so rows seeded before the
 * halftone garden carry `effect: "cloth"` and `clothDensity`. Those are
 * migrated on read rather than in SQL — the content column is jsonb, and a
 * section whose content fails to parse is silently dropped from the page.
 */
export const gateContentSchema = z.preprocess(
  (raw) => {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return raw
    const content: Record<string, unknown> = { ...(raw as Record<string, unknown>) }
    if (content.effect === "cloth") content.effect = "bloom"
    if (content.density === undefined && content.clothDensity !== undefined) {
      content.density = content.clothDensity
    }
    delete content.clothDensity
    return content
  },
  z.object({
    effect: z.enum(["bloom", "none"]).default("bloom"),
    showSubscribe: z.boolean().default(true),
    navItems: z
      .array(z.string().min(1).max(40))
      .max(8)
      .default(["shop", "lookbook", "shipping", "contact"]),
    density: z.enum(["auto", "low", "high"]).default("auto"),
  }),
)

export const HOME_SECTION_TYPES = [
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
] as const
export type HomeSectionType = (typeof HOME_SECTION_TYPES)[number]

export const homeSectionContentSchemas = {
  hero: heroContentSchema,
  marquee: marqueeContentSchema,
  product_grid: productGridContentSchema,
  editorial: editorialContentSchema,
  image_banner: imageBannerContentSchema,
  feature_row: featureRowContentSchema,
  faq: faqContentSchema,
  reviews: reviewsContentSchema,
  newsletter: newsletterContentSchema,
  gate: gateContentSchema,
} as const satisfies Record<HomeSectionType, z.ZodType>

/** Discriminated write shape used by admin create/update. */
export const homeSectionUpsertSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("hero"), content: heroContentSchema, isActive: z.boolean() }),
  z.object({ type: z.literal("marquee"), content: marqueeContentSchema, isActive: z.boolean() }),
  z.object({
    type: z.literal("product_grid"),
    content: productGridContentSchema,
    isActive: z.boolean(),
  }),
  z.object({
    type: z.literal("editorial"),
    content: editorialContentSchema,
    isActive: z.boolean(),
  }),
  z.object({
    type: z.literal("image_banner"),
    content: imageBannerContentSchema,
    isActive: z.boolean(),
  }),
  z.object({
    type: z.literal("feature_row"),
    content: featureRowContentSchema,
    isActive: z.boolean(),
  }),
  z.object({ type: z.literal("faq"), content: faqContentSchema, isActive: z.boolean() }),
  z.object({ type: z.literal("reviews"), content: reviewsContentSchema, isActive: z.boolean() }),
  z.object({
    type: z.literal("newsletter"),
    content: newsletterContentSchema,
    isActive: z.boolean(),
  }),
  z.object({ type: z.literal("gate"), content: gateContentSchema, isActive: z.boolean() }),
])
export type HomeSectionUpsert = z.infer<typeof homeSectionUpsertSchema>

// ── Public content views ────────────────────────────────────────────

export const faqItemViewSchema = z.object({
  id: uuidSchema,
  question: z.string(),
  answer: z.string(),
})
export type FaqItemView = z.infer<typeof faqItemViewSchema>

export const reviewViewSchema = z.object({
  id: uuidSchema,
  authorName: z.string(),
  rating: z.number().int().min(1).max(5),
  title: z.string().nullable(),
  body: z.string(),
  isFeatured: z.boolean(),
  reviewedAt: z.iso.datetime({ offset: true }),
})
export type ReviewView = z.infer<typeof reviewViewSchema>

export const pageViewSchema = z.object({
  slug: slugSchema,
  title: z.string(),
  /** Markdown source; the storefront renders and sanitizes it. */
  body: z.string(),
  seo: z.object({ title: z.string().nullable(), description: z.string().nullable() }),
})
export type PageView = z.infer<typeof pageViewSchema>

/**
 * One entry in the view dropdown that sits above the shop grid. The owner
 * names them and says what each one shows, so "all" and "popular" are data
 * rather than hard-coded labels. `sort` is the ordering a view arrives with;
 * a shopper who picks their own sort in the filter drawer overrides it.
 */
export const listingViewSchema = z.object({
  label: z.string().min(1).max(24),
  sort: productSortSchema.default("featured"),
  /** Narrow to products flagged featured — how "popular" differs from "all". */
  featuredOnly: z.boolean().default(false),
})
export type ListingView = z.infer<typeof listingViewSchema>

/** What a shop that has never been configured shows. */
export const DEFAULT_LISTING_VIEWS: ListingView[] = [
  { label: "all", sort: "featured", featuredOnly: false },
  { label: "popular", sort: "featured", featuredOnly: true },
]

export const socialLinksSchema = z.object({
  instagram: z.url().optional(),
  tiktok: z.url().optional(),
  line: z.url().optional(),
  facebook: z.url().optional(),
})

/** GET /v1/site — chrome data for header, footer, SEO defaults. */
export const siteViewSchema = z.object({
  brandName: z.string(),
  tagline: z.string().nullable(),
  announcement: z.object({ active: z.boolean(), items: z.array(z.string()) }),
  contact: z.object({
    email: z.string().nullable(),
    phone: z.string().nullable(),
    address: z.string().nullable(),
  }),
  socialLinks: socialLinksSchema,
  seo: z.object({
    title: z.string().nullable(),
    description: z.string().nullable(),
    ogImageKey: z.string().nullable(),
  }),
  shippingNote: z.string().nullable(),
  dbdBadge: z.object({ imageKey: z.string(), href: z.url() }).nullable(),
  nav: z.array(z.object({ label: z.string(), href: z.string() })),
  /** The shop's view dropdown, owner-defined. Never empty — the reader falls
   *  back to DEFAULT_LISTING_VIEWS rather than rendering a dead control. */
  listingViews: z.array(listingViewSchema).min(1),
})
export type SiteView = z.infer<typeof siteViewSchema>
