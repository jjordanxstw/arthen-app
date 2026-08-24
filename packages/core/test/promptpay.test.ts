import { describe, expect, it } from "vitest"
import { money } from "../src/money"
import { buildPromptPayPayload, crc16ccittFalse, PromptPayProvider } from "../src/payment/promptpay"

/** Minimal EMV TLV parser used to verify structure independently. */
function parseTlv(payload: string): Map<string, string> {
  const fields = new Map<string, string>()
  let i = 0
  while (i < payload.length) {
    const id = payload.slice(i, i + 2)
    const len = Number(payload.slice(i + 2, i + 4))
    expect(Number.isInteger(len), `bad length at index ${i}`).toBe(true)
    fields.set(id, payload.slice(i + 4, i + 4 + len))
    i += 4 + len
  }
  expect(i).toBe(payload.length) // no trailing garbage
  return fields
}

describe("crc16ccittFalse", () => {
  it('matches the CRC catalogue check value for "123456789"', () => {
    // CRC-16/CCITT-FALSE check value 0x29B1 (CRC RevEng catalogue).
    expect(crc16ccittFalse("123456789")).toBe("29B1")
  })

  it("pads to 4 uppercase hex digits", () => {
    expect(crc16ccittFalse("")).toBe("FFFF")
    expect(crc16ccittFalse("A")).toMatch(/^[0-9A-F]{4}$/)
  })
})

describe("buildPromptPayPayload", () => {
  const payload = buildPromptPayPayload({
    promptpayId: "0066812345678",
    amount: money(269000), // ฿2,690.00
  })

  it("produces the exact expected payload for a known input", () => {
    const body =
      "000201" + // 00: version 01
      "010212" + // 01: dynamic QR
      "2937" + // 29: merchant account, length 37
      "0016A000000677010111" + // AID
      "01130066812345678" + // mobile proxy
      "5303764" + // 53: currency THB (764)
      "54072690.00" + // 54: amount
      "5802TH" + // 58: country
      "6304" // 63: CRC tag + length
    expect(payload).toBe(body + crc16ccittFalse(body))
  })

  it("has a structurally valid TLV encoding with all required tags", () => {
    const fields = parseTlv(payload)
    expect([...fields.keys()]).toEqual(["00", "01", "29", "53", "54", "58", "63"])
    expect(fields.get("00")).toBe("01")
    expect(fields.get("01")).toBe("12")
    expect(fields.get("53")).toBe("764")
    expect(fields.get("54")).toBe("2690.00")
    expect(fields.get("58")).toBe("TH")
    expect(fields.get("63")).toHaveLength(4)

    const sub = parseTlv(fields.get("29") ?? "")
    expect(sub.get("00")).toBe("A000000677010111")
    expect(sub.get("01")).toBe("0066812345678")
  })

  it("checksums over the payload including the literal 6304", () => {
    const withoutCrc = payload.slice(0, -4)
    expect(withoutCrc.endsWith("6304")).toBe(true)
    expect(payload.slice(-4)).toBe(crc16ccittFalse(withoutCrc))
  })

  it("formats satang amounts exactly", () => {
    const p = buildPromptPayPayload({ promptpayId: "0066812345678", amount: money(123456) })
    expect(parseTlv(p).get("54")).toBe("1234.56")
  })

  it("uses proxy subtag 02 for 13-digit national IDs", () => {
    const p = buildPromptPayPayload({ promptpayId: "1234567890123", amount: money(100) })
    const sub = parseTlv(parseTlv(p).get("29") ?? "")
    expect(sub.get("02")).toBe("1234567890123")
    expect(sub.has("01")).toBe(false)
  })

  it("rejects non-THB, non-positive amounts, and malformed IDs", () => {
    expect(() =>
      buildPromptPayPayload({ promptpayId: "0066812345678", amount: money(100, "USD") }),
    ).toThrow(/THB/)
    expect(() => buildPromptPayPayload({ promptpayId: "0066812345678", amount: money(0) })).toThrow(
      /positive/,
    )
    expect(() => buildPromptPayPayload({ promptpayId: "0812345678", amount: money(100) })).toThrow(
      /PromptPay ID/,
    )
  })
})

describe("PromptPayProvider", () => {
  it("creates a QR intent with no provider ref", async () => {
    const provider = new PromptPayProvider({ promptpayId: "0066812345678" })
    const intent = await provider.createPayment({
      orderNumber: "PO-260825-0001",
      amount: money(269000),
    })
    expect(intent.provider).toBe("promptpay")
    expect(intent.method).toBe("promptpay_qr")
    expect(intent.ref).toBeNull()
    expect(intent.qrPayload).toContain("A000000677010111")
    expect(intent.amount.amountMinor).toBe(269000)
  })
})
