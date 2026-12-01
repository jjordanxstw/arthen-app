import { describe, expect, it } from "vitest"
import { apiEnvSchema, parseEnv } from "../src/env"
import {
  checkoutRequestSchema,
  coverSchema,
  productListQuerySchema,
  sizeChartSchema,
} from "../src/index"

describe("product list facets", () => {
  it("reads one occurrence of a facet key as a one-value facet", () => {
    expect(productListQuerySchema.parse({ availability: "in_stock" }).availability).toEqual([
      "in_stock",
    ])
  })

  it("reads a repeated key as the whole facet", () => {
    expect(
      productListQuerySchema.parse({ availability: ["in_stock", "preorder"] }).availability,
    ).toEqual(["in_stock", "preorder"])
  })

  it("drops the retired 'all' sentinel, which asked no question", () => {
    expect(productListQuerySchema.parse({ availability: "all" }).availability).toEqual([])
  })

  // The resilience contract. zValidator answers a parse failure with a bare
  // 400 the app's error handler never sees, and the storefront turns any
  // non-2xx into a failed render — so an old link naming a value we have
  // since retired has to show the shop, not an error page.
  it("drops an unknown value rather than rejecting the whole query", () => {
    const parsed = productListQuerySchema.safeParse({ availability: "nonsense" })
    expect(parsed.success).toBe(true)
    expect(parsed.success && parsed.data.availability).toEqual([])
  })

  it("leaves both facets undefined when neither key is present", () => {
    const parsed = productListQuerySchema.parse({})
    expect(parsed.availability).toBeUndefined()
    expect(parsed.size).toBeUndefined()
  })
})

describe("cover", () => {
  it("fills in every default, so an unconfigured shop still opens on a menu", () => {
    expect(coverSchema.parse({})).toEqual({
      effect: "bloom",
      showSubscribe: true,
      navItems: ["shop", "lookbook", "shipping", "contact"],
      density: "auto",
    })
  })

  it("keeps what the owner set", () => {
    const parsed = coverSchema.parse({ effect: "none", showSubscribe: false, navItems: ["shop"] })
    expect(parsed.effect).toBe("none")
    expect(parsed.showSubscribe).toBe(false)
    expect(parsed.navItems).toEqual(["shop"])
  })

  it("rejects an unknown effect rather than silently drawing a room", () => {
    expect(coverSchema.safeParse({ effect: "cloth" }).success).toBe(false)
  })

  it("caps the menu — the cover is one screen with no scroll", () => {
    const tooMany = Array.from({ length: 9 }, (_, i) => `item-${i}`)
    expect(coverSchema.safeParse({ navItems: tooMany }).success).toBe(false)
  })
})

describe("checkout request", () => {
  const base = {
    items: [{ variantId: "6f9619ff-8b86-4d01-b42d-00c04fc964ff", qty: 1 }],
    email: "customer@example.com",
    phone: "081-234-5678",
    shippingAddress: {
      recipient: "Somchai P.",
      phone: "0812345678",
      line1: "99/1 Sukhumvit 55",
      subdistrict: "Khlong Tan Nuea",
      district: "Watthana",
      province: "Bangkok",
      postalCode: "10110",
    },
  }

  it("normalizes phone numbers and accepts Thai addresses", () => {
    const parsed = checkoutRequestSchema.parse(base)
    expect(parsed.phone).toBe("0812345678")
    expect(parsed.shippingAddress.postalCode).toBe("10110")
  })

  it("rejects bad postal codes and empty carts", () => {
    expect(
      checkoutRequestSchema.safeParse({
        ...base,
        shippingAddress: { ...base.shippingAddress, postalCode: "1234" },
      }).success,
    ).toBe(false)
    expect(checkoutRequestSchema.safeParse({ ...base, items: [] }).success).toBe(false)
  })
})

describe("size chart", () => {
  it("validates the tabular shape", () => {
    expect(
      sizeChartSchema.safeParse({
        columns: ["Size", "Waist (cm)", "Length (cm)"],
        rows: [{ label: "M", values: ["76", "102"] }],
      }).success,
    ).toBe(true)
  })
})

describe("env parsing", () => {
  it("applies development defaults from an empty env", () => {
    const env = parseEnv(apiEnvSchema, {})
    expect(env.ENVIRONMENT).toBe("development")
    expect(env.RESERVATION_TTL_MINUTES).toBe(30)
    expect(env.MANUAL_ORDER_TTL_HOURS).toBe(24)
    expect(env.STOREFRONT_URL).toBe("http://localhost:3000")
  })

  it("fails loudly in production, naming every missing variable", () => {
    expect(() => parseEnv(apiEnvSchema, { ENVIRONMENT: "production" })).toThrow(
      /BETTER_AUTH_SECRET is required in production/,
    )
    expect(() => parseEnv(apiEnvSchema, { ENVIRONMENT: "production" })).toThrow(/PROMPTPAY_ID/)
  })

  it("treats empty strings as missing", () => {
    const env = parseEnv(apiEnvSchema, { CDN_BASE_URL: "", LINE_CHANNEL_SECRET: "" })
    expect(env.CDN_BASE_URL).toBeUndefined()
    expect(env.LINE_CHANNEL_SECRET).toBeUndefined()
  })
})
