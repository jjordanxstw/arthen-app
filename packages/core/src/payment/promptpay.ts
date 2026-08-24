import { AppError } from "../errors"
import { type Money, toDecimalString } from "../money"
import type { CreatePaymentInput, PaymentIntent, PaymentProvider } from "./provider"

/**
 * CRC-16/CCITT-FALSE: poly 0x1021, init 0xFFFF, no reflection, no xorout.
 * Catalogue check value: crc16("123456789") === "29B1".
 */
export function crc16ccittFalse(input: string): string {
  let crc = 0xffff
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0")
}

const tlv = (id: string, value: string): string => {
  if (value.length > 99) {
    throw new AppError("INTERNAL", `EMV field ${id} exceeds 99 characters`)
  }
  return `${id}${String(value.length).padStart(2, "0")}${value}`
}

const PROMPTPAY_AID = "A000000677010111"

const proxySubTag = (promptpayId: string): "01" | "02" => {
  // "0066XXXXXXXXX" = mobile number in EMV format; a bare 13-digit number is a
  // Thai national ID / tax ID (national IDs never start with 0).
  if (/^0066\d{9}$/.test(promptpayId)) return "01"
  if (/^\d{13}$/.test(promptpayId)) return "02"
  throw new AppError(
    "INTERNAL",
    `PromptPay ID must be "0066" + 9 digits (mobile) or a 13-digit national ID, got "${promptpayId}"`,
  )
}

/**
 * Dynamic (one-time, amount-locked) PromptPay payload per the EMVCo QR spec:
 * 00 "01" · 01 "12" · 29 [AID + proxy] · 53 "764" · 54 amount · 58 "TH" · 63 CRC.
 * The CRC is computed over the whole payload including the literal "6304".
 */
export function buildPromptPayPayload(input: { promptpayId: string; amount: Money }): string {
  const { promptpayId, amount } = input
  if (amount.currency !== "THB") {
    throw new AppError("INTERNAL", `PromptPay only supports THB, got ${amount.currency}`)
  }
  if (amount.amountMinor <= 0) {
    throw new AppError("INTERNAL", "PromptPay amount must be positive")
  }
  const merchantAccount = tlv(
    "29",
    tlv("00", PROMPTPAY_AID) + tlv(proxySubTag(promptpayId), promptpayId),
  )
  const body =
    tlv("00", "01") +
    tlv("01", "12") +
    merchantAccount +
    tlv("53", "764") +
    tlv("54", toDecimalString(amount)) +
    tlv("58", "TH")
  const withCrcTag = `${body}6304`
  return withCrcTag + crc16ccittFalse(withCrcTag)
}

export class PromptPayProvider implements PaymentProvider {
  readonly name = "promptpay"
  private readonly promptpayId: string

  constructor(config: { promptpayId: string }) {
    this.promptpayId = config.promptpayId
  }

  createPayment(input: CreatePaymentInput): Promise<PaymentIntent> {
    return Promise.resolve({
      provider: this.name,
      ref: null,
      method: "promptpay_qr",
      amount: input.amount,
      qrPayload: buildPromptPayPayload({ promptpayId: this.promptpayId, amount: input.amount }),
      expiresAt: null, // the order's own expires_at drives the countdown
    })
  }
}
