/**
 * Money is always integer minor units plus an ISO currency code.
 * No floats ever cross a layer boundary; floats appear only transiently
 * inside display formatting.
 */
export type Money = { amountMinor: number; currency: string }

export const money = (amountMinor: number, currency = "THB"): Money => {
  if (!Number.isSafeInteger(amountMinor)) {
    throw new TypeError(`Money amount must be a safe integer of minor units, got ${amountMinor}`)
  }
  if (!/^[A-Z]{3}$/.test(currency)) {
    throw new TypeError(`Money currency must be a 3-letter ISO code, got "${currency}"`)
  }
  return { amountMinor, currency }
}

const assertSameCurrency = (a: Money, b: Money): void => {
  if (a.currency !== b.currency) {
    throw new TypeError(`Currency mismatch: ${a.currency} vs ${b.currency}`)
  }
}

export const addMoney = (a: Money, b: Money): Money => {
  assertSameCurrency(a, b)
  return money(a.amountMinor + b.amountMinor, a.currency)
}

export const subtractMoney = (a: Money, b: Money): Money => {
  assertSameCurrency(a, b)
  return money(a.amountMinor - b.amountMinor, a.currency)
}

export const multiplyMoney = (m: Money, qty: number): Money => {
  if (!Number.isSafeInteger(qty) || qty < 0) {
    throw new TypeError(`Money can only be multiplied by a non-negative integer, got ${qty}`)
  }
  return money(m.amountMinor * qty, m.currency)
}

/** Percentage of an amount, rounded half-up to the nearest minor unit. */
export const percentOf = (m: Money, percent: number): Money => {
  if (!Number.isFinite(percent) || percent < 0) {
    throw new TypeError(`Percent must be a non-negative number, got ${percent}`)
  }
  // percent kept in integer basis points to avoid float drift
  const basisPoints = Math.round(percent * 100)
  return money(Math.round((m.amountMinor * basisPoints) / 10_000), m.currency)
}

const fractionDigitsCache = new Map<string, number>()

const fractionDigitsFor = (currency: string): number => {
  const cached = fractionDigitsCache.get(currency)
  if (cached !== undefined) return cached
  const digits =
    new Intl.NumberFormat("en-US", { style: "currency", currency }).resolvedOptions()
      .maximumFractionDigits ?? 2
  fractionDigitsCache.set(currency, digits)
  return digits
}

/** "฿2,690" for whole amounts, "฿2,690.50" when there are satang. */
export const formatMoney = (m: Money, locale = "en-US"): string => {
  const digits = fractionDigitsFor(m.currency)
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: m.currency,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    trailingZeroDisplay: "stripIfInteger",
  }).format(m.amountMinor / 10 ** digits)
}

/** "2690.00" — exact decimal string in major units, for EMVCo payloads and CSV. */
export const toDecimalString = (m: Money): string => {
  const digits = fractionDigitsFor(m.currency)
  if (digits === 0) return String(m.amountMinor)
  const base = 10 ** digits
  const sign = m.amountMinor < 0 ? "-" : ""
  const abs = Math.abs(m.amountMinor)
  return `${sign}${Math.floor(abs / base)}.${String(abs % base).padStart(digits, "0")}`
}
