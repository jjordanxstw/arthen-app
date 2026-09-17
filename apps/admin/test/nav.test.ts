import { describe, expect, it } from "vitest"
import { NAV_GROUPS, NAV_ITEMS, navItemFor } from "@/nav"

describe("navigation model", () => {
  it("lists every screen exactly once, each with an icon", () => {
    const paths = NAV_ITEMS.map((item) => item.to)
    expect(new Set(paths).size).toBe(paths.length)
    expect(paths).toEqual(
      expect.arrayContaining([
        "/",
        "/analytics",
        "/orders",
        "/customers",
        "/discounts",
        "/products",
        "/collections",
        "/inventory",
        "/pages",
        "/faq",
        "/reviews",
        "/settings",
        "/staff",
        "/media",
        "/subscribers",
        "/audit",
      ]),
    )
    for (const item of NAV_ITEMS) expect(typeof item.icon).toBe("object")
    for (const group of NAV_GROUPS) expect(group.items.length).toBeGreaterThan(0)
  })

  it("resolves nested paths to their section for the breadcrumb", () => {
    expect(navItemFor("/")?.item.label).toBe("Dashboard")
    expect(navItemFor("/products/abc-123")?.item.to).toBe("/products")
    expect(navItemFor("/products/abc-123")?.group.id).toBe("catalog")
    expect(navItemFor("/orders")?.group.id).toBe("sales")
    expect(navItemFor("/subscribers")?.group.id).toBe("marketing")
    expect(navItemFor("/nowhere")).toBeNull()
  })
})
