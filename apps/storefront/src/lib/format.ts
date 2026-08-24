import { formatMoney, type Money } from "@arthen/core"

export const price = (m: Money): string => formatMoney(m)

const BKK = "Asia/Bangkok"

/** "20 Oct 2026" in Bangkok time, from an ISO date or datetime. */
export const formatDate = (iso: string): string =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: BKK,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso.length === 10 ? `${iso}T00:00:00+07:00` : iso))

/** "20 Oct 2026, 14:32" in Bangkok time. */
export const formatDateTime = (iso: string): string =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: BKK,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso))
