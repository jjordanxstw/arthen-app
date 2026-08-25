import { describe, expect, it } from "vitest"
import { apiEnvSchema, parseEnv } from "../src/env"
import { checkoutRequestSchema, homeSectionUpsertSchema, sizeChartSchema } from "../src/index"

describe("home section schemas", () => {
  it("accepts a valid hero section", () => {
    const parsed = homeSectionUpsertSchema.parse({
      type: "hero",
      content: {
        imageKey: "content/hero.jpg",
        heading: "Drop 01",
        ctaLabel: "Shop",
        ctaHref: "/products/x",
      },
      isActive: true,
    })
    expect(parsed.type).toBe("hero")
  })

  it("rejects content that does not match the section type", () => {
    const result = homeSectionUpsertSchema.safeParse({
      type: "hero",
      content: { items: ["not a hero"] },
      isActive: true,
    })
    expect(result.success).toBe(false)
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
    expect(env.RESERVATION_TTL_HOURS).toBe(24)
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
