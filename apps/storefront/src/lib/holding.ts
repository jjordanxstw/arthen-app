import type { MaintenanceView } from "@arthen/contracts"
import { getCloudflareContext } from "@opennextjs/cloudflare"
import { cache } from "react"
import { HOLDING_CACHE_TTL_SECONDS, HOLDING_KEY, type HoldingKv } from "./holding-shared"

/**
 * Server-side read of the holding flag, deduped per request.
 *
 * The middleware reads the same KV key a moment earlier, so this almost always
 * lands on the edge cache it just warmed. Kept separate from the middleware
 * copy because middleware ships as its own bundle and must stay tiny.
 *
 * Returns null when KV is unavailable or the owner has never saved — callers
 * treat that as "the shop is open", matching the middleware's fail-open.
 */
export const readHolding = cache(async (): Promise<MaintenanceView | null> => {
  try {
    const { env } = await getCloudflareContext({ async: true })
    const kv = (env as unknown as { KV?: HoldingKv }).KV
    if (!kv) return null
    const raw = await kv.get(HOLDING_KEY, { cacheTtl: HOLDING_CACHE_TTL_SECONDS })
    return raw ? (JSON.parse(raw) as MaintenanceView) : null
  } catch (error) {
    console.error("holding: KV unreadable", error)
    return null
  }
})
