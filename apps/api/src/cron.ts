import { backupFailedAdmin, dailySummaryAdmin } from "@arthen/core"
import {
  countExpiringSoon,
  dailySummaryData,
  expireDueOrders,
  exportAllTables,
  nextReservationExpiry,
  rebuildDailyMetrics,
} from "@arthen/db"
import type { Deps } from "./app"
import type { Bindings } from "./env"
import { isDue, readWatermark, writeWatermark } from "./expiry"
import { gzip } from "./r2"

const bangkokDateLabel = (d: Date): string =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d)

/**
 * Every 5 minutes: release expired holds. Idempotent by construction.
 *
 * Consults the KV watermark first (see `expiry.ts`). On a shop with nothing
 * held that check answers from KV alone, so Postgres is never woken and the
 * Neon compute is free to suspend.
 */
export async function runExpiry(deps: Deps, kv: KVNamespace): Promise<void> {
  const now = new Date()
  if (!isDue(await readWatermark(kv), now)) return
  await sweepExpiry(deps, kv)
}

/**
 * The unconditional pass: expire what is due, then record the next due moment.
 * Called by `runExpiry` once the watermark says something is due, and once a
 * day from the summary cron — which already has the database awake — so a lost
 * KV write can never strand a hold for longer than a day.
 */
export async function sweepExpiry(deps: Deps, kv: KVNamespace): Promise<void> {
  const result = await expireDueOrders(deps.db)
  await writeWatermark(kv, await nextReservationExpiry(deps.db))
  if (result.expiredOrders > 0) {
    console.log(
      `cron expiry: released ${result.releasedReservations} reservations, expired ${result.expiredOrders} orders`,
    )
  }
}

/** 02:00 ICT: the owner's daily digest on LINE. */
export async function runDailySummary(deps: Deps, kv: KVNamespace): Promise<void> {
  const now = new Date()
  // The database is awake for the digest anyway, so this is the cheapest place
  // to re-derive the watermark and heal any KV write the cron may have lost.
  await sweepExpiry(deps, kv)
  // The rollup that keeps a twelve-month chart off the orders table. Free
  // here: this cron already woke the database for the digest below.
  await rebuildDailyMetrics(deps.db, now)
  const { perSize, proofsPending } = await dailySummaryData(deps.db, now)
  const expiringSoon = await countExpiringSoon(deps.db, now, 6)
  const totalClaimed = perSize.reduce((acc, row) => acc + row.claimed, 0)
  const minQuantity = perSize[0]?.minQuantity ?? null
  await deps.notifier.lineAdmin(
    dailySummaryAdmin({
      dateLabel: bangkokDateLabel(now),
      perSize: perSize.map((row) => ({ size: row.size, claimed: row.claimed, quota: row.quota })),
      totalClaimed,
      minQuantity,
      proofsPending,
      expiringSoonCount: expiringSoon,
    }),
  )
}

/** Days of nightly backups kept before the cron deletes them. */
export const BACKUP_RETENTION_DAYS = 30

/** 03:00 ICT: full-table JSON export, gzipped, to the private bucket. Alerts on failure. */
export async function runBackup(deps: Deps, bindings: Bindings): Promise<void> {
  const now = new Date()
  const dateKey = now.toISOString().slice(0, 10)
  try {
    const payload = await exportAllTables(deps.db, now)
    const compressed = await gzip(JSON.stringify(payload))
    await bindings.R2_PRIVATE.put(`backups/${dateKey}.json.gz`, compressed, {
      httpMetadata: { contentType: "application/gzip" },
    })
    console.log(`cron backup: backups/${dateKey}.json.gz (${compressed.byteLength} bytes)`)

    // Retention: ISO date keys compare lexically; ≤ a few dozen objects, no paging.
    const cutoff = new Date(now.getTime() - BACKUP_RETENTION_DAYS * 86_400_000)
      .toISOString()
      .slice(0, 10)
    const listed = await bindings.R2_PRIVATE.list({ prefix: "backups/" })
    for (const object of listed.objects) {
      const day = object.key.slice("backups/".length, "backups/".length + 10)
      if (day < cutoff) await bindings.R2_PRIVATE.delete(object.key)
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    await deps.notifier.lineAdmin(
      backupFailedAdmin({ dateLabel: bangkokDateLabel(now), error: message }),
    )
    throw error
  }
}

export async function runScheduled(cron: string, deps: Deps, bindings: Bindings): Promise<void> {
  switch (cron) {
    case "*/5 * * * *":
      await runExpiry(deps, bindings.KV)
      break
    case "0 19 * * *":
      await runDailySummary(deps, bindings.KV)
      break
    case "0 20 * * *":
      await runBackup(deps, bindings)
      break
    default:
      // Manual trigger (wrangler dev --test-scheduled): run the expiry pass.
      await runExpiry(deps, bindings.KV)
  }
}
