import { z } from "zod"
import { productSortSchema } from "./catalog"
import { slugSchema, uuidSchema } from "./common"

// ── The cover (home_sections' only survivor) ────────────────────────

/**
 * The cover is the whole homepage: one screen that opens on a menu, the way a
 * game does. It used to be one row in a ten-type `home_sections` builder, of
 * which only this type was ever placed — the other nine had editors and
 * renderers that nothing reached. The builder is gone; this is now plain
 * columns on `site_settings`.
 *
 * `effect: "none"` keeps the panel and drops the pixel room behind it, which
 * is the lever the runbook reaches for if the room ever hurts conversion.
 */
export const coverSchema = z.object({
  effect: z.enum(["bloom", "none"]).default("bloom"),
  showSubscribe: z.boolean().default(true),
  navItems: z
    .array(z.string().min(1).max(40))
    .max(8)
    .default(["shop", "lookbook", "shipping", "contact"]),
  density: z.enum(["auto", "low", "high"]).default("auto"),
})
export type Cover = z.infer<typeof coverSchema>

/** What a shop that has never been configured shows. */
export const DEFAULT_COVER: Cover = {
  effect: "bloom",
  showSubscribe: true,
  navItems: ["shop", "lookbook", "shipping", "contact"],
  density: "auto",
}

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
  source: z.enum(["owner", "customer"]),
  reviewedAt: z.iso.datetime({ offset: true }),
})
export type ReviewView = z.infer<typeof reviewViewSchema>

/** What a customer sends from the review link in the delivery email. */
export const customerReviewSchema = z.object({
  orderNumber: z.string().min(1).max(40),
  token: z.string().min(8).max(200),
  authorName: z.string().trim().min(1).max(60),
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().max(120).nullable().default(null),
  body: z.string().trim().min(10).max(2000),
})
export type CustomerReview = z.infer<typeof customerReviewSchema>

/** What the review page needs before the form renders. */
export const reviewContextSchema = z.object({
  orderNumber: z.string(),
  productName: z.string(),
  alreadyReviewed: z.boolean(),
})
export type ReviewContext = z.infer<typeof reviewContextSchema>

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

// ── Holding page (maintenance mode) ─────────────────────────────────

/**
 * One dated line on the holding page — "17.09.26 · fitting sample 02".
 * The shop is shut, so this is the only thing a visitor can read; a brand
 * that keeps it current reads as alive rather than abandoned.
 */
export const holdingNoteSchema = z.object({
  id: uuidSchema,
  /** Calendar day, not an instant: the reader only ever sees a date. */
  notedOn: z.iso.date(),
  /**
   * A paragraph, not a line: the log is the only place the shop speaks while
   * it is shut, so there is room to say what is actually happening. Carries
   * `**bold**` and nothing else (core/rich-text) — never markup.
   */
  body: z.string().min(1).max(4000),
})
export type HoldingNote = z.infer<typeof holdingNoteSchema>

export const holdingNoteUpsertSchema = holdingNoteSchema.omit({ id: true }).extend({
  isPublished: z.boolean().default(true),
})
export type HoldingNoteUpsert = z.infer<typeof holdingNoteUpsertSchema>

/**
 * 503 tells Google the shop is shut *for now*: it keeps the URLs it already
 * indexed and comes back later. 200 would invite it to index the holding page
 * itself. 503 is right for a pre-launch hold, but only for a few weeks — past
 * that Google starts treating it as permanent.
 */
export const MAINTENANCE_STATUS_CODES = [503, 200] as const

/**
 * What the storefront needs to decide whether to serve the shop, mirrored into
 * KV on every save. Deliberately self-contained: the middleware reads this one
 * value and nothing else, so a closed shop costs zero database queries.
 */
export const maintenanceViewSchema = z.object({
  active: z.boolean(),
  heading: z.string(),
  message: z.string(),
  logoKey: z.string().nullable(),
  statusCode: z.union([z.literal(503), z.literal(200)]),
  /** Lets an existing customer still pay and track while the shop is shut. */
  allowOrders: z.boolean(),
  notes: z.array(holdingNoteSchema),
  /**
   * The shop's own FAQ, mirrored here rather than fetched: the holding page
   * answers the questions a shut shop invites, and it has to do it without a
   * query. Edited on the FAQ screen like every other answer.
   */
  faq: z.array(faqItemViewSchema),
  socialLinks: socialLinksSchema,
  brandName: z.string(),
  /** Cookie value that gets past the page. Lives in KV, never in a page. */
  previewToken: z.string(),
})
export type MaintenanceView = z.infer<typeof maintenanceViewSchema>

/** Admin write shape. The password is write-only — it is stored hashed. */
export const maintenanceUpdateSchema = z.object({
  active: z.boolean().optional(),
  heading: z.string().max(80).optional(),
  message: z.string().max(280).optional(),
  logoKey: z.string().max(300).nullable().optional(),
  statusCode: z.union([z.literal(503), z.literal(200)]).optional(),
  allowOrders: z.boolean().optional(),
  /** Empty string clears it, leaving the shop with no way in but a redeploy. */
  password: z.string().max(200).optional(),
})
export type MaintenanceUpdate = z.infer<typeof maintenanceUpdateSchema>

/** What admin reads back: everything but the password itself. */
export const maintenanceAdminViewSchema = maintenanceViewSchema.extend({
  hasPassword: z.boolean(),
  updatedAt: z.iso.datetime({ offset: true }),
})
export type MaintenanceAdminView = z.infer<typeof maintenanceAdminViewSchema>

export const holdingUnlockSchema = z.object({ password: z.string().min(1).max(200) })
export type HoldingUnlock = z.infer<typeof holdingUnlockSchema>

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
  /** The homepage. Rides along here so `/` costs one request, not two. */
  cover: coverSchema,
})
export type SiteView = z.infer<typeof siteViewSchema>
