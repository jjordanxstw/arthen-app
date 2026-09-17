import { AppError } from "@arthen/core"
import { and, desc, eq, ilike, or, sql } from "drizzle-orm"
import type { Db, DbLike } from "../client"
import { adminActions, media, subscribers } from "../schema"

// ── Subscribers ─────────────────────────────────────────────────────

export interface SubscribeInput {
  email: string
  source?: string
}

/**
 * Idempotent on email.
 *
 * Someone who signs up again after unsubscribing is opting back in, so the
 * status resets — but an already-subscribed address keeps its original
 * `createdAt`, because that is when they actually joined.
 */
export async function subscribe(db: DbLike, input: SubscribeInput) {
  await db
    .insert(subscribers)
    .values({
      email: input.email.trim().toLowerCase(),
      source: input.source ?? null,
      unsubscribeToken: newUnsubscribeToken(),
    })
    .onConflictDoUpdate({
      target: subscribers.email,
      set: { status: "subscribed", updatedAt: new Date() },
    })
}

/** 128 bits of URL-safe token. Enough that guessing one is not a strategy. */
const newUnsubscribeToken = (): string => crypto.randomUUID().replaceAll("-", "")

export interface SubscriberListQuery {
  page: number
  pageSize: number
  status?: "subscribed" | "unsubscribed"
  source?: string
  q?: string
}

export async function listSubscribers(db: DbLike, query: SubscriberListQuery) {
  const filters = [
    query.status ? eq(subscribers.status, query.status) : undefined,
    query.source ? eq(subscribers.source, query.source) : undefined,
    query.q ? ilike(subscribers.email, `%${query.q}%`) : undefined,
  ].filter((f) => f !== undefined)
  const where = filters.length > 0 ? and(...filters) : undefined

  const [rows, total] = await Promise.all([
    db
      .select()
      .from(subscribers)
      .where(where)
      .orderBy(desc(subscribers.createdAt))
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize),
    db.select({ count: sql<number>`count(*)::int` }).from(subscribers).where(where),
  ])
  return { rows, total: total[0]?.count ?? 0 }
}

/** Signups per day and the running totals the admin header shows. */
export async function subscriberStats(db: DbLike, days: number) {
  const [totals, bySource, daily] = await Promise.all([
    db
      .select({
        total: sql<number>`count(*)::int`,
        subscribed: sql<number>`count(*) FILTER (WHERE status = 'subscribed')::int`,
      })
      .from(subscribers),
    db
      .select({ source: subscribers.source, count: sql<number>`count(*)::int` })
      .from(subscribers)
      .groupBy(subscribers.source)
      .orderBy(desc(sql`count(*)`)),
    db
      .select({
        day: sql<string>`(created_at AT TIME ZONE 'Asia/Bangkok')::date::text`,
        count: sql<number>`count(*)::int`,
      })
      .from(subscribers)
      .where(sql`created_at >= now() - make_interval(days => ${days})`)
      .groupBy(sql`(created_at AT TIME ZONE 'Asia/Bangkok')::date`)
      .orderBy(sql`(created_at AT TIME ZONE 'Asia/Bangkok')::date`),
  ])
  return {
    total: totals[0]?.total ?? 0,
    subscribed: totals[0]?.subscribed ?? 0,
    bySource: bySource.map((row) => ({ source: row.source ?? "direct", count: row.count })),
    daily,
  }
}

export async function allSubscriberRows(db: DbLike) {
  return db.select().from(subscribers).orderBy(desc(subscribers.createdAt))
}

export async function setSubscriberStatus(
  db: DbLike,
  id: string,
  status: "subscribed" | "unsubscribed",
) {
  const rows = await db
    .update(subscribers)
    .set({ status, updatedAt: new Date() })
    .where(eq(subscribers.id, id))
    .returning()
  return rows[0]
}

export async function deleteSubscriber(db: DbLike, id: string) {
  const rows = await db.delete(subscribers).where(eq(subscribers.id, id)).returning()
  return rows[0]
}

/**
 * The one-click opt-out behind an emailed link. Answers the same whether the
 * token matched or not — a token is a capability, and confirming which ones
 * exist would leak the list.
 */
export async function unsubscribeByToken(db: DbLike, token: string): Promise<void> {
  await db
    .update(subscribers)
    .set({ status: "unsubscribed", updatedAt: new Date() })
    .where(eq(subscribers.unsubscribeToken, token))
}

// ── Audit ───────────────────────────────────────────────────────────

export interface AuditInput {
  actorId: string | null
  actorEmail: string
  action: string
  entityType: string
  entityId?: string
  before?: unknown
  after?: unknown
  ip?: string
}

export async function writeAudit(db: DbLike, input: AuditInput) {
  await db.insert(adminActions).values({
    actorId: input.actorId,
    actorEmail: input.actorEmail,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId ?? null,
    before: input.before ?? null,
    after: input.after ?? null,
    ip: input.ip ?? null,
  })
}

export async function listAudit(db: DbLike, page: number, pageSize: number) {
  const [rows, total] = await Promise.all([
    db
      .select()
      .from(adminActions)
      .orderBy(desc(adminActions.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.select({ count: sql<number>`count(*)::int` }).from(adminActions),
  ])
  return { rows, total: total[0]?.count ?? 0 }
}

// ── Media library ───────────────────────────────────────────────────

export interface MediaInsert {
  r2Key: string
  filename: string
  mime: string
  sizeBytes: number
  width?: number | null
  height?: number | null
  alt?: string | null
  uploadedBy: string
}

export async function insertMedia(db: Db, input: MediaInsert) {
  const rows = await db
    .insert(media)
    .values({
      r2Key: input.r2Key,
      filename: input.filename,
      mime: input.mime,
      sizeBytes: input.sizeBytes,
      width: input.width ?? null,
      height: input.height ?? null,
      alt: input.alt ?? null,
      uploadedBy: input.uploadedBy,
    })
    .onConflictDoNothing({ target: media.r2Key })
    .returning()
  return rows[0] ?? null
}

export async function listMedia(db: DbLike, q: string | undefined, page: number, pageSize: number) {
  const where = q ? or(ilike(media.filename, `%${q}%`), ilike(media.alt, `%${q}%`)) : undefined
  const [rows, total] = await Promise.all([
    db
      .select()
      .from(media)
      .where(where)
      .orderBy(desc(media.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.select({ count: sql<number>`count(*)::int` }).from(media).where(where),
  ])
  return { rows, total: total[0]?.count ?? 0 }
}

export async function updateMediaAlt(db: Db, id: string, alt: string) {
  const rows = await db.update(media).set({ alt }).where(eq(media.id, id)).returning()
  if (rows.length === 0) throw new AppError("NOT_FOUND", "Media not found")
  return rows[0]
}

export async function deleteMedia(db: Db, id: string) {
  const rows = await db.delete(media).where(eq(media.id, id)).returning()
  if (rows.length === 0) throw new AppError("NOT_FOUND", "Media not found")
  return rows[0]
}
