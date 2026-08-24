const BANGKOK_TZ = "Asia/Bangkok"

/** "YYMMDD" for the Bangkok business day containing the given instant. */
export function bangkokDateKey(at: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: BANGKOK_TZ,
    year: "2-digit",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(at)
  const get = (type: string): string => {
    const part = parts.find((p) => p.type === type)
    if (!part) throw new Error(`Missing date part "${type}"`)
    return part.value
  }
  return `${get("year")}${get("month")}${get("day")}`
}

/**
 * "PO-YYMMDD-XXXX". The sequence is issued atomically by the database
 * (next_order_number); this only formats it.
 */
export function formatOrderNumber(seq: number, at: Date = new Date()): string {
  if (!Number.isSafeInteger(seq) || seq < 1) {
    throw new TypeError(`Order sequence must be a positive integer, got ${seq}`)
  }
  return `PO-${bangkokDateKey(at)}-${String(seq).padStart(4, "0")}`
}

export const ORDER_NUMBER_RE = /^PO-\d{6}-\d{4,}$/

export const isOrderNumber = (s: string): boolean => ORDER_NUMBER_RE.test(s)
