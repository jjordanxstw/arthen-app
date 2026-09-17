import type { MoneyDto } from "@arthen/contracts"
import { formatMoney } from "@arthen/core"

export const price = (m: MoneyDto): string => formatMoney(m)

export const priceMinor = (amountMinor: number, currency = "THB"): string =>
  formatMoney({ amountMinor, currency })

const BKK = "Asia/Bangkok"

export const formatDateTime = (iso: string | Date): string =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: BKK,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso))

export const formatDate = (iso: string | Date): string =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: BKK,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(typeof iso === "string" && iso.length === 10 ? `${iso}T00:00:00+07:00` : iso))

/** "2690.00" input → 269000 minor. Rejects NaN as null. */
export const parseBahtToMinor = (input: string): number | null => {
  const cleaned = input.replace(/[,฿\s]/g, "")
  if (!cleaned) return null
  const value = Number(cleaned)
  if (!Number.isFinite(value)) return null
  return Math.round(value * 100)
}

export const minorToBaht = (minor: number | null | undefined): string =>
  minor === null || minor === undefined ? "" : (minor / 100).toFixed(2)

/** ISO ↔ the value a datetime-local input wants (minute precision, no zone). */
export const toLocalInput = (iso: string | null): string => (iso ? iso.slice(0, 16) : "")
export const fromLocalInput = (value: string): string | null =>
  value ? new Date(value).toISOString() : null
