import { describe, expect, it } from "vitest"
import {
  addMoney,
  formatMoney,
  money,
  multiplyMoney,
  percentOf,
  subtractMoney,
  toDecimalString,
} from "../src/money"

describe("money()", () => {
  it("builds integer minor-unit money, defaulting to THB", () => {
    expect(money(269000)).toEqual({ amountMinor: 269000, currency: "THB" })
    expect(money(0, "USD")).toEqual({ amountMinor: 0, currency: "USD" })
  })

  it("rejects non-integer and unsafe amounts", () => {
    expect(() => money(26.9)).toThrow(TypeError)
    expect(() => money(Number.NaN)).toThrow(TypeError)
    expect(() => money(Number.POSITIVE_INFINITY)).toThrow(TypeError)
    expect(() => money(2 ** 53)).toThrow(TypeError)
  })

  it("rejects malformed currency codes", () => {
    expect(() => money(100, "th")).toThrow(TypeError)
    expect(() => money(100, "BAHT")).toThrow(TypeError)
  })
})

describe("arithmetic", () => {
  it("adds and subtracts without float drift", () => {
    // The float classic: 0.1 + 0.2. In minor units it is exact.
    expect(addMoney(money(10), money(20)).amountMinor).toBe(30)
    let acc = money(0)
    for (let i = 0; i < 1000; i++) acc = addMoney(acc, money(1))
    expect(acc.amountMinor).toBe(1000)
    expect(subtractMoney(money(30), money(10)).amountMinor).toBe(20)
  })

  it("throws on currency mismatch", () => {
    expect(() => addMoney(money(100, "THB"), money(100, "USD"))).toThrow(/mismatch/i)
    expect(() => subtractMoney(money(100, "THB"), money(100, "USD"))).toThrow(/mismatch/i)
  })

  it("multiplies by non-negative integers only", () => {
    expect(multiplyMoney(money(269000), 3).amountMinor).toBe(807000)
    expect(multiplyMoney(money(269000), 0).amountMinor).toBe(0)
    expect(() => multiplyMoney(money(100), -1)).toThrow(TypeError)
    expect(() => multiplyMoney(money(100), 1.5)).toThrow(TypeError)
  })

  it("computes percentages rounded half-up in minor units", () => {
    expect(percentOf(money(26900), 10).amountMinor).toBe(2690)
    expect(percentOf(money(999), 7.5).amountMinor).toBe(75) // 74.925 → 75
    expect(percentOf(money(100), 0.5).amountMinor).toBe(1) // 0.5 → 1 (half-up)
    expect(percentOf(money(1), 33.33).amountMinor).toBe(0)
  })
})

describe("formatMoney", () => {
  it('renders "฿2,690" for whole THB amounts', () => {
    expect(formatMoney(money(269000))).toBe("฿2,690")
  })

  it("keeps satang when present", () => {
    expect(formatMoney(money(269050))).toBe("฿2,690.50")
  })
})

describe("toDecimalString", () => {
  it("is exact for EMV amount fields", () => {
    expect(toDecimalString(money(269000))).toBe("2690.00")
    expect(toDecimalString(money(123456))).toBe("1234.56")
    expect(toDecimalString(money(5))).toBe("0.05")
  })
})
