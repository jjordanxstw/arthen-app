import { getMaintenance, schema } from "@arthen/db"
import { eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import {
  checkoutBody,
  createOwner,
  dbAvailable,
  seedCatalog,
  setupTestApi,
  signIn,
  type TestApi,
} from "./helpers"

const available = await dbAvailable()

describe.runIf(available)("publishing, reviews and the preview token", () => {
  let api: TestApi
  let cookie: string

  beforeAll(async () => {
    api = await setupTestApi()
    const owner = await createOwner(api.db, "owner@publish.test", "owner-password-123")
    cookie = await signIn(api, owner.email, owner.password)
  })
  afterAll(async () => {
    await api.close()
  })

  const authed = (path: string, init: RequestInit = {}) =>
    api.request(path, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        origin: "http://localhost:5173",
        Cookie: cookie,
        ...(init.headers ?? {}),
      },
    })

  const HOUR = 60 * 60 * 1000

  describe("scheduled products", () => {
    it("hides an active product until its publish time, then shows it", async () => {
      const { productId } = await seedCatalog(api.db, { quota: 5 })
      const [row] = await api.db
        .select({ slug: schema.products.slug })
        .from(schema.products)
        .where(eq(schema.products.id, productId))
      const slug = row?.slug ?? ""

      await api.db
        .update(schema.products)
        .set({ publishAt: new Date(Date.now() + HOUR) })
        .where(eq(schema.products.id, productId))
      expect((await api.request(`/v1/catalog/products/${slug}`)).status).toBe(404)
      const listed = (await (await api.request("/v1/catalog/products")).json()) as {
        items: { slug: string }[]
      }
      expect(listed.items.some((p) => p.slug === slug)).toBe(false)

      await api.db
        .update(schema.products)
        .set({ publishAt: new Date(Date.now() - HOUR) })
        .where(eq(schema.products.id, productId))
      expect((await api.request(`/v1/catalog/products/${slug}`)).status).toBe(200)
    })
  })

  describe("scheduled pages", () => {
    it("keeps a published page off the site until its time", async () => {
      const future = new Date(Date.now() + HOUR).toISOString()
      const res = await authed("/v1/admin/pages", {
        method: "POST",
        body: JSON.stringify({
          slug: "later",
          title: "Later",
          body: "Not yet.",
          isPublished: true,
          publishAt: future,
        }),
      })
      expect(res.status).toBe(201)
      const { id } = (await res.json()) as { id: string }
      expect((await api.request("/v1/pages/later")).status).toBe(404)

      const past = new Date(Date.now() - HOUR).toISOString()
      const patched = await authed(`/v1/admin/pages/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          slug: "later",
          title: "Later",
          body: "Now.",
          isPublished: true,
          publishAt: past,
        }),
      })
      expect(patched.status).toBe(200)
      expect((await api.request("/v1/pages/later")).status).toBe(200)
    })
  })

  describe("customer reviews", () => {
    const deliveredOrder = async (ip: string) => {
      const { variantId, productId } = await seedCatalog(api.db, { quota: 5 })
      const res = await api.request("/v1/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json", "cf-connecting-ip": ip },
        body: JSON.stringify(checkoutBody(variantId)),
      })
      expect(res.status).toBe(201)
      await api.flush()
      const { orderNumber, payToken } = (await res.json()) as {
        orderNumber: string
        payToken: string
      }
      await api.db
        .update(schema.orders)
        .set({ status: "delivered", confirmedAt: new Date() })
        .where(eq(schema.orders.orderNumber, orderNumber))
      return { orderNumber, payToken, productId }
    }

    it("needs the order's own token, and takes one review per order", async () => {
      const { orderNumber, payToken, productId } = await deliveredOrder("8.1.1.1")

      const wrong = await api.request(`/v1/reviews/context?order=${orderNumber}&t=nope`)
      expect(wrong.status).toBe(404)

      const ctx = await api.request(`/v1/reviews/context?order=${orderNumber}&t=${payToken}`)
      expect(ctx.status).toBe(200)
      expect(((await ctx.json()) as { alreadyReviewed: boolean }).alreadyReviewed).toBe(false)

      const body = {
        orderNumber,
        token: payToken,
        authorName: "Korn",
        rating: 5,
        title: "Fits true to size",
        body: "Took an M at 182cm and it sits exactly where the chart said it would.",
      }
      const first = await api.request("/v1/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json", "cf-connecting-ip": "8.1.1.1" },
        body: JSON.stringify(body),
      })
      expect(first.status).toBe(201)
      const again = await api.request("/v1/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json", "cf-connecting-ip": "8.1.1.1" },
        body: JSON.stringify(body),
      })
      expect(again.status).toBe(400)

      // Lands unpublished, tied to the order and the product it was for.
      const [row] = await api.db
        .select()
        .from(schema.reviews)
        .where(eq(schema.reviews.authorName, "Korn"))
      expect(row?.isPublished).toBe(false)
      expect(row?.source).toBe("customer")
      expect(row?.productId).toBe(productId)
    })

    it("feeds the product rating only from published customer reviews", async () => {
      const { orderNumber, payToken, productId } = await deliveredOrder("8.1.1.2")
      const [product] = await api.db
        .select({ slug: schema.products.slug })
        .from(schema.products)
        .where(eq(schema.products.id, productId))
      const slug = product?.slug ?? ""

      // An owner-typed testimonial never counts.
      await api.db.insert(schema.reviews).values({
        authorName: "Owner",
        rating: 5,
        body: "Typed in at launch.",
        productId,
        isPublished: true,
        source: "owner",
      })
      const before = (await (await api.request(`/v1/catalog/products/${slug}`)).json()) as {
        rating: unknown
      }
      expect(before.rating).toBeNull()

      await api.request("/v1/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json", "cf-connecting-ip": "8.1.1.2" },
        body: JSON.stringify({
          orderNumber,
          token: payToken,
          authorName: "Fern",
          rating: 4,
          title: null,
          body: "Good weight of fabric; runs a touch long in the leg.",
        }),
      })
      // Still unpublished — nothing changes until the owner approves it.
      const pending = (await (await api.request(`/v1/catalog/products/${slug}`)).json()) as {
        rating: unknown
      }
      expect(pending.rating).toBeNull()

      await api.db
        .update(schema.reviews)
        .set({ isPublished: true })
        .where(eq(schema.reviews.authorName, "Fern"))
      const after = (await (await api.request(`/v1/catalog/products/${slug}`)).json()) as {
        rating: { average: number; count: number } | null
      }
      expect(after.rating).toEqual({ average: 4, count: 1 })
    })
  })

  describe("holding preview token", () => {
    it("hands out the token on a correct password and rotates it with the password", async () => {
      const set = await authed("/v1/admin/maintenance", {
        method: "PATCH",
        body: JSON.stringify({ password: "let-me-in-please" }),
      })
      expect(set.status).toBe(200)
      const { previewToken: first } = await getMaintenance(api.db)
      expect(first).toMatch(/^[0-9a-f]{32}$/)

      const unlock = await api.request("/v1/holding/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json", "cf-connecting-ip": "8.2.2.1" },
        body: JSON.stringify({ password: "let-me-in-please" }),
      })
      expect(unlock.status).toBe(200)
      expect(((await unlock.json()) as { token: string }).token).toBe(first)

      await authed("/v1/admin/maintenance", {
        method: "PATCH",
        body: JSON.stringify({ password: "a-different-one" }),
      })
      const { previewToken: second } = await getMaintenance(api.db)
      expect(second).not.toBe(first)

      // Editing anything else leaves the token — and every open preview — alone.
      await authed("/v1/admin/maintenance", {
        method: "PATCH",
        body: JSON.stringify({ heading: "back soon" }),
      })
      expect((await getMaintenance(api.db)).previewToken).toBe(second)
    })
  })
})
