import { describe, expect, it } from "vitest"
import { money, percentOf } from "../src/money"
import { calculateOrderTotal } from "../src/pricing"

describe("calculateOrderTotal", () => {
  it("sums items, adds shipping, applies no discount by default", () => {
    const result = calculateOrderTotal({
      items: [
        { unitPrice: money(269000), qty: 2 },
        { unitPrice: money(99000), qty: 1 },
      ],
      shipping: money(5000),
    })
    expect(result.subtotal.amountMinor).toBe(637000)
    expect(result.shipping.amountMinor).toBe(5000)
    expect(result.discount.amountMinor).toBe(0)
    expect(result.total.amountMinor).toBe(642000)
  })

  it("handles an empty cart as zero subtotal", () => {
    const result = calculateOrderTotal({ items: [], shipping: money(5000) })
    expect(result.subtotal.amountMinor).toBe(0)
    expect(result.total.amountMinor).toBe(5000)
  })

  it("applies percentage discounts with minor-unit rounding", () => {
    const subtotalOnly = calculateOrderTotal({
      items: [{ unitPrice: money(269000), qty: 1 }],
      shipping: money(0),
    })
    const tenPercent = percentOf(subtotalOnly.subtotal, 10)
    const result = calculateOrderTotal({
      items: [{ unitPrice: money(269000), qty: 1 }],
      shipping: money(5000),
      discount: tenPercent,
    })
    expect(result.discount.amountMinor).toBe(26900)
    expect(result.total.amountMinor).toBe(269000 + 5000 - 26900)

    // Odd amounts round in minor units, never fractions of a satang.
    const odd = percentOf(money(99999), 12.5) // 12499.875 → 12500
    expect(odd.amountMinor).toBe(12500)
  })

  it("never returns a negative total", () => {
    const result = calculateOrderTotal({
      items: [{ unitPrice: money(1000), qty: 1 }],
      shipping: money(0),
      discount: money(999999),
    })
    expect(result.total.amountMinor).toBe(0)
  })

  it("rejects currency mixes", () => {
    expect(() =>
      calculateOrderTotal({
        items: [{ unitPrice: money(1000, "USD"), qty: 1 }],
        shipping: money(5000, "THB"),
      }),
    ).toThrow(/mismatch/i)
  })
})
