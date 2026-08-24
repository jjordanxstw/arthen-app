import { describe, expect, it } from "vitest"
import { bangkokDateKey, formatOrderNumber, isOrderNumber } from "../src/order/number"

describe("order numbers", () => {
  it("formats PO-YYMMDD-XXXX using the Bangkok calendar day", () => {
    const at = new Date("2026-08-25T10:00:00Z") // 17:00 in Bangkok, same day
    expect(formatOrderNumber(7, at)).toBe("PO-260825-0007")
  })

  it("rolls to the next Bangkok day at 17:00 UTC", () => {
    const lateUtc = new Date("2026-08-24T18:30:00Z") // 01:30 on the 25th in Bangkok
    expect(bangkokDateKey(lateUtc)).toBe("260825")
    const beforeMidnight = new Date("2026-08-24T16:59:00Z") // 23:59 on the 24th in Bangkok
    expect(bangkokDateKey(beforeMidnight)).toBe("260824")
  })

  it("pads the sequence and grows past 9999 without truncation", () => {
    const at = new Date("2026-08-25T10:00:00Z")
    expect(formatOrderNumber(1, at)).toBe("PO-260825-0001")
    expect(formatOrderNumber(12345, at)).toBe("PO-260825-12345")
  })

  it("rejects non-positive sequences", () => {
    expect(() => formatOrderNumber(0)).toThrow(TypeError)
    expect(() => formatOrderNumber(-1)).toThrow(TypeError)
    expect(() => formatOrderNumber(1.5)).toThrow(TypeError)
  })

  it("validates order-number shape", () => {
    expect(isOrderNumber("PO-260825-0007")).toBe(true)
    expect(isOrderNumber("PO-260825-12345")).toBe(true)
    expect(isOrderNumber("po-260825-0007")).toBe(false)
    expect(isOrderNumber("PO-2608-0007")).toBe(false)
    expect(isOrderNumber("ORDER-1")).toBe(false)
  })
})
