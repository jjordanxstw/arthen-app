import { defineCloudflareConfig } from "@opennextjs/cloudflare"
import kvIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/kv-incremental-cache"

/**
 * Workers have no filesystem, so Next's incremental cache needs a backing
 * store or `revalidate` is silently a no-op and every render hits the API —
 * which is what kept the Neon compute awake around the clock.
 *
 * KV rather than R2: the namespace is already bound for rate limiting and the
 * expiry watermark, so there is no extra bucket for the owner to create. Its
 * eventual consistency (up to ~60s) sits inside the revalidate windows chosen
 * in `src/lib/api.ts`.
 *
 * No tag cache: OpenNext's KV tag cache is experimental and up to 60s stale,
 * which is no fresher than the time-based windows it would replace. Admin
 * edits appear on the next revalidation — 60s for catalog, 5 min for chrome.
 */
export default defineCloudflareConfig({
  incrementalCache: kvIncrementalCache,
})
