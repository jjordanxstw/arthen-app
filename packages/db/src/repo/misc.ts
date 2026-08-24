import { AppError } from "@arthen/core"
import { desc, eq, ilike, or, sql } from "drizzle-orm"
import type { Db, DbLike } from "../client"
import { adminActions, media, waitlist } from "../schema"

// ── Waitlist ────────────────────────────────────────────────────────

export interface WaitlistInsert {
  email: string
  lineId?: string
  productId?: string
  interestedSize?: string
  heightCm?: number
  weightKg?: number
  source?: string
}

/** Idempotent on email: re-signup refreshes interest rather than failing. */
export async function upsertWaitlist(db: DbLike, input: WaitlistInsert) {
  await db
    .insert(waitlist)
    .values({
      email: input.email,
      lineId: input.lineId ?? null,
      productId: input.productId ?? null,
      interestedSize: input.interestedSize ?? null,
      heightCm: input.heightCm ?? null,
      weightKg: input.weightKg ?? null,
      source: input.source ?? null,
    })
    .onConflictDoUpdate({
      target: waitlist.email,
      set: {
        interestedSize: input.interestedSize ?? null,
        heightCm: input.heightCm ?? null,
        weightKg: input.weightKg ?? null,
      },
    })
}

export async function listWaitlist(db: DbLike, page: number, pageSize: number) {
  const [rows, total] = await Promise.all([
    db
      .select()
      .from(waitlist)
      .orderBy(desc(waitlist.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.select({ count: sql<number>`count(*)::int` }).from(waitlist),
  ])
  return { rows, total: total[0]?.count ?? 0 }
}

export async function waitlistSizeDistribution(db: DbLike) {
  return db
    .select({ size: waitlist.interestedSize, count: sql<number>`count(*)::int` })
    .from(waitlist)
    .groupBy(waitlist.interestedSize)
    .orderBy(waitlist.interestedSize)
}

export async function allWaitlistRows(db: DbLike) {
  return db.select().from(waitlist).orderBy(desc(waitlist.createdAt))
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
