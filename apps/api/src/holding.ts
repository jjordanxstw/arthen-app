import type { MaintenanceView } from "@arthen/contracts"
import type { DbLike } from "@arthen/db"
import { getMaintenance } from "@arthen/db"

/**
 * The holding page, mirrored into KV.
 *
 * Postgres stays the source of truth, but the storefront must be able to
 * answer "is the shop shut?" without waking the database — otherwise turning
 * maintenance on would *raise* Neon compute instead of dropping it to nothing,
 * because every crawler hitting a closed shop would still cost a query.
 *
 * The storefront middleware reads this key and nothing else. Writes happen on
 * every admin save, so the two can only disagree for as long as KV takes to
 * propagate (seconds, bounded by the read cacheTtl below).
 */
export const HOLDING_KEY = "holding:v1"

/** A minute of staleness on a flag the owner toggles by hand is invisible. */
export const HOLDING_CACHE_TTL_SECONDS = 60

export async function syncHolding(kv: KVNamespace, db: DbLike): Promise<MaintenanceView> {
  const view = await getMaintenance(db)
  try {
    await kv.put(HOLDING_KEY, JSON.stringify(view))
  } catch (error) {
    // The admin save itself succeeded; surfacing this as a 500 would be a lie.
    // The next save retries, and the storefront falls closed in the meantime.
    console.error("holding: KV mirror failed — storefront may lag behind", error)
  }
  return view
}
