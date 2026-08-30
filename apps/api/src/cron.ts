import { backupFailedAdmin, dailySummaryAdmin } from "@arthen/core"
import { countExpiringSoon, dailySummaryData, expireDueOrders, exportAllTables } from "@arthen/db"
import type { Deps } from "./app"
import type { Bindings } from "./env"
import { gzip } from "./r2"

const bangkokDateLabel = (d: Date): string =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d)

/** Every 5 minutes: release expired holds. Idempotent by construction. */
export async function runExpiry(deps: Deps): Promise<void> {
  const result = await expireDueOrders(deps.db)
  if (result.expiredOrders > 0) {
    console.log(
      `cron expiry: released ${result.releasedReservations} reservations, expired ${result.expiredOrders} orders`,
    )
  }
}

/** 02:00 ICT: the owner's daily digest on LINE. */
export async function runDailySummary(deps: Deps): Promise<void> {
  const now = new Date()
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
      await runExpiry(deps)
      break
    case "0 19 * * *":
      await runDailySummary(deps)
      break
    case "0 20 * * *":
      await runBackup(deps, bindings)
      break
    default:
      // Manual trigger (wrangler dev --test-scheduled): run the expiry pass.
      await runExpiry(deps)
  }
}
