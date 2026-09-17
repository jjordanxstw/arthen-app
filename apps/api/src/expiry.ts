/**
 * The expiry watermark.
 *
 * `runExpiry` used to open a transaction against Postgres every five minutes,
 * whether or not anything was held. Neon suspends a compute after five idle
 * minutes, so that one cron alone kept the database awake 24/7 — roughly
 * 182 CU-hours a month against a 100-hour free allowance.
 *
 * The fix is to keep the answer to "is anything due yet?" in Workers KV, which
 * the cron can read for free. Postgres is touched only when the watermark says
 * a hold has actually fallen due, or when the watermark is missing.
 *
 * Failure modes, deliberately asymmetric:
 * - Watermark missing/unreadable → run the database pass. A KV outage must
 *   never strand a customer's quota.
 * - Watermark earlier than the truth → one wasted pass, then it self-corrects.
 * - Watermark later than the truth → holds linger. Only reachable if a KV
 *   write is lost, and bounded by the daily sweep in `runDailySummary`.
 */

const KEY = "expiry:next"
/** Nothing is held. Distinct from a missing key, which means "don't know". */
const NONE = "none"
/** KV is eventually consistent; a minute of staleness is well inside the cron. */
const CACHE_TTL_SECONDS = 60

export type Watermark = { kind: "none" } | { kind: "at"; at: Date } | { kind: "unknown" }

export async function readWatermark(kv: KVNamespace): Promise<Watermark> {
  try {
    const raw = await kv.get(KEY, { cacheTtl: CACHE_TTL_SECONDS })
    if (raw === null) return { kind: "unknown" }
    if (raw === NONE) return { kind: "none" }
    const at = new Date(raw)
    return Number.isNaN(at.getTime()) ? { kind: "unknown" } : { kind: "at", at }
  } catch (error) {
    console.warn("expiry watermark: KV read failed, falling back to a database pass", error)
    return { kind: "unknown" }
  }
}

/** Records the authoritative answer after a database pass. */
export async function writeWatermark(kv: KVNamespace, next: Date | null): Promise<void> {
  try {
    await kv.put(KEY, next ? next.toISOString() : NONE)
  } catch (error) {
    console.warn("expiry watermark: KV write failed", error)
  }
}

/**
 * Pulls the watermark earlier when a new hold is created. Monotonic downward:
 * a later date never overwrites an earlier one, so the cron can only ever be
 * early, never late. A missing key is left missing — "don't know" already
 * forces a database pass, which is stricter than any date we could write.
 */
export async function armWatermark(kv: KVNamespace, expiresAt: Date | null): Promise<void> {
  if (!expiresAt) return
  try {
    const current = await readWatermark(kv)
    if (current.kind === "at" && current.at <= expiresAt) return
    await kv.put(KEY, expiresAt.toISOString())
  } catch (error) {
    console.warn("expiry watermark: KV arm failed", error)
  }
}

/** True when a hold is due (or we cannot tell) and Postgres must be consulted. */
export function isDue(mark: Watermark, now: Date): boolean {
  if (mark.kind === "none") return false
  if (mark.kind === "unknown") return true
  return mark.at <= now
}
