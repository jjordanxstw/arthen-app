import { z } from "zod"
import { productCardSchema } from "./catalog"
import { uuidSchema } from "./common"
import {
  editorialContentSchema,
  faqContentSchema,
  faqItemViewSchema,
  featureRowContentSchema,
  gateContentSchema,
  heroContentSchema,
  imageBannerContentSchema,
  newsletterContentSchema,
  reviewsContentSchema,
  reviewViewSchema,
} from "./content"

// GET /v1/home returns sections fully resolved: grids carry their products,
// the marquee its strings, FAQ/review sections their rows — the storefront
// renders without follow-up requests.

const base = { id: uuidSchema, position: z.number().int() }

export const resolvedHomeSectionSchema = z.discriminatedUnion("type", [
  z.object({ ...base, type: z.literal("hero"), content: heroContentSchema }),
  z.object({ ...base, type: z.literal("marquee"), items: z.array(z.string()) }),
  z.object({
    ...base,
    type: z.literal("product_grid"),
    title: z.string().nullable(),
    products: z.array(productCardSchema),
  }),
  z.object({ ...base, type: z.literal("editorial"), content: editorialContentSchema }),
  z.object({ ...base, type: z.literal("image_banner"), content: imageBannerContentSchema }),
  z.object({ ...base, type: z.literal("feature_row"), content: featureRowContentSchema }),
  z.object({
    ...base,
    type: z.literal("faq"),
    content: faqContentSchema,
    items: z.array(faqItemViewSchema),
  }),
  z.object({
    ...base,
    type: z.literal("reviews"),
    content: reviewsContentSchema,
    summary: z.object({ average: z.number(), count: z.number().int() }),
    reviews: z.array(reviewViewSchema),
  }),
  z.object({ ...base, type: z.literal("newsletter"), content: newsletterContentSchema }),
  z.object({ ...base, type: z.literal("gate"), content: gateContentSchema }),
])
export type ResolvedHomeSection = z.infer<typeof resolvedHomeSectionSchema>

export const homeViewSchema = z.object({
  sections: z.array(resolvedHomeSectionSchema),
})
export type HomeView = z.infer<typeof homeViewSchema>
