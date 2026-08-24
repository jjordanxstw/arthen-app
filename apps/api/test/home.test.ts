import type { ResolvedHomeSection } from "@arthen/contracts"
import { schema } from "@arthen/db"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { dbAvailable, seedCatalog, setupTestApi, type TestApi } from "./helpers"

const available = await dbAvailable()

describe.runIf(available)("GET /v1/home", () => {
  let api: TestApi

  beforeAll(async () => {
    api = await setupTestApi()

    await api.db.insert(schema.siteSettings).values({
      id: 1,
      announcementItems: ["FALLBACK ANNOUNCEMENT"],
      announcementActive: true,
      brandName: "TEST",
    })
    const { productId } = await seedCatalog(api.db, { quota: 5 })
    await api.db
      .insert(schema.faqItems)
      .values({ question: "Q?", answer: "A.", position: 0, isActive: true })
    await api.db.insert(schema.reviews).values({
      authorName: "Reviewer",
      rating: 5,
      body: "Great.",
      productId,
      isFeatured: true,
      isPublished: true,
    })

    const sections: {
      type: (typeof schema.homeSections.$inferInsert)["type"]
      content: Record<string, unknown>
    }[] = [
      { type: "marquee", content: {} }, // empty → falls back to announcement items
      { type: "hero", content: { imageKey: "content/hero.svg", heading: "H" } },
      { type: "product_grid", content: { limit: 8 } },
      {
        type: "feature_row",
        content: {
          items: [
            { icon: "shipping", label: "Ship" },
            { icon: "quality", label: "Made" },
          ],
        },
      },
      { type: "editorial", content: { body: "Body copy." } },
      { type: "image_banner", content: { imageKey: "content/banner.svg" } },
      { type: "faq", content: {} },
      { type: "reviews", content: { featuredOnly: true, limit: 6 } },
      { type: "newsletter", content: { heading: "Join" } },
    ]
    await api.db
      .insert(schema.homeSections)
      .values(sections.map((s, position) => ({ ...s, position, isActive: true })))
    // A section with corrupt content must be skipped, never crash the page.
    await api.db.insert(schema.homeSections).values({
      type: "hero",
      content: { wrong: "shape" },
      position: 99,
      isActive: true,
    })
  })
  afterAll(async () => {
    await api.close()
  })

  it("renders every section type without a section-specific crash", async () => {
    const res = await api.request("/v1/home")
    expect(res.status).toBe(200)
    const body = (await res.json()) as { sections: ResolvedHomeSection[] }

    const types = body.sections.map((s) => s.type)
    expect(types).toEqual([
      "marquee",
      "hero",
      "product_grid",
      "feature_row",
      "editorial",
      "image_banner",
      "faq",
      "reviews",
      "newsletter",
    ])
  })

  it("resolves data per type: marquee fallback, grid products, faq items, review summary", async () => {
    const res = await api.request("/v1/home")
    const body = (await res.json()) as { sections: ResolvedHomeSection[] }
    const byType = new Map(body.sections.map((s) => [s.type, s]))

    const marquee = byType.get("marquee")
    expect(marquee?.type === "marquee" && marquee.items).toEqual(["FALLBACK ANNOUNCEMENT"])

    const grid = byType.get("product_grid")
    expect(grid?.type === "product_grid" && grid.products.length).toBeGreaterThan(0)

    const faq = byType.get("faq")
    expect(faq?.type === "faq" && faq.items).toHaveLength(1)

    const reviews = byType.get("reviews")
    if (reviews?.type !== "reviews") throw new Error("reviews section missing")
    expect(reviews.summary.count).toBe(1)
    expect(reviews.summary.average).toBe(5)
    expect(reviews.reviews).toHaveLength(1)
  })

  it("skips sections whose stored content fails its schema (the corrupt hero)", async () => {
    const res = await api.request("/v1/home")
    const body = (await res.json()) as { sections: ResolvedHomeSection[] }
    expect(body.sections.filter((s) => s.type === "hero")).toHaveLength(1)
  })
})
