import type {
  FaqItemView,
  HoldingNote,
  HoldingNoteUpsert,
  MaintenanceAdminView,
  MaintenanceUpdate,
  MaintenanceView,
} from "@arthen/contracts"
import { desc, eq } from "drizzle-orm"
import type { Db, DbLike } from "../client"
import { holdingNotes, siteSettings } from "../schema"
import { getSiteSettings, listActiveFaq } from "./content"

type SettingsRow = NonNullable<Awaited<ReturnType<typeof getSiteSettings>>>

/**
 * The holding page, assembled in one shape.
 *
 * This is what gets mirrored into KV. It is deliberately everything the
 * storefront needs, so a shut shop answers from the edge without a single
 * Postgres query — which is the whole point of shutting it before launch.
 */
export function toMaintenanceView(
  row: SettingsRow,
  notes: HoldingNote[],
  faq: FaqItemView[],
): MaintenanceView {
  return {
    active: row.maintenanceActive,
    heading: row.maintenanceHeading,
    message: row.maintenanceMessage,
    logoKey: row.maintenanceLogoR2Key,
    statusCode: row.maintenanceStatusCode === 200 ? 200 : 503,
    allowOrders: row.maintenanceAllowOrders,
    notes,
    faq,
    socialLinks: row.socialLinks,
    brandName: row.brandName,
    previewToken: row.maintenancePreviewToken,
  }
}

export async function listHoldingNotes(db: DbLike, publishedOnly: boolean): Promise<HoldingNote[]> {
  const rows = await db
    .select()
    .from(holdingNotes)
    .orderBy(desc(holdingNotes.notedOn), desc(holdingNotes.createdAt))
  return rows
    .filter((row) => !publishedOnly || row.isPublished)
    .map((row) => ({ id: row.id, notedOn: row.notedOn, body: row.body }))
}

/** Admin needs the drafts too, plus whether a way in exists. */
export async function listHoldingNotesAdmin(db: DbLike) {
  return db
    .select()
    .from(holdingNotes)
    .orderBy(desc(holdingNotes.notedOn), desc(holdingNotes.createdAt))
}

export async function getMaintenance(db: DbLike): Promise<MaintenanceView> {
  const [row, notes, faq] = await Promise.all([
    getSiteSettings(db),
    listHoldingNotes(db, true),
    listActiveFaq(db),
  ])
  if (!row) throw new Error("site settings missing")
  return toMaintenanceView(row, notes, faq)
}

export async function getMaintenanceAdmin(db: DbLike): Promise<MaintenanceAdminView> {
  const row = await getSiteSettings(db)
  if (!row) throw new Error("site settings missing")
  const [notes, faq] = await Promise.all([listHoldingNotes(db, true), listActiveFaq(db)])
  return {
    ...toMaintenanceView(row, notes, faq),
    hasPassword: row.maintenancePasswordHash !== null,
    updatedAt: row.updatedAt.toISOString(),
  }
}

export interface MaintenanceWrite extends Omit<MaintenanceUpdate, "password"> {
  /** Already hashed by the caller — this package never imports a hasher. */
  passwordHash?: string | null
}

export async function updateMaintenance(db: Db, input: MaintenanceWrite): Promise<MaintenanceView> {
  const patch: Partial<typeof siteSettings.$inferInsert> = { updatedAt: new Date() }
  if (input.active !== undefined) patch.maintenanceActive = input.active
  if (input.heading !== undefined) patch.maintenanceHeading = input.heading
  if (input.message !== undefined) patch.maintenanceMessage = input.message
  if (input.logoKey !== undefined) patch.maintenanceLogoR2Key = input.logoKey
  if (input.statusCode !== undefined) patch.maintenanceStatusCode = input.statusCode
  if (input.allowOrders !== undefined) patch.maintenanceAllowOrders = input.allowOrders
  if (input.passwordHash !== undefined) {
    patch.maintenancePasswordHash = input.passwordHash
    // A new password ends every preview issued under the old one.
    patch.maintenancePreviewToken = crypto.randomUUID().replaceAll("-", "")
  }

  await getSiteSettings(db) // self-heals the singleton row before updating it
  await db.update(siteSettings).set(patch).where(eq(siteSettings.id, 1))
  return getMaintenance(db)
}

/** The stored hash, for the unlock endpoint. Never leaves the API. */
export async function getMaintenancePasswordHash(db: DbLike): Promise<string | null> {
  const row = await getSiteSettings(db)
  return row?.maintenancePasswordHash ?? null
}

export async function upsertHoldingNote(db: DbLike, input: HoldingNoteUpsert, id?: string) {
  if (id) {
    const rows = await db
      .update(holdingNotes)
      .set({ notedOn: input.notedOn, body: input.body, isPublished: input.isPublished })
      .where(eq(holdingNotes.id, id))
      .returning()
    return rows[0]
  }
  const rows = await db.insert(holdingNotes).values(input).returning()
  return rows[0]
}

export async function deleteHoldingNote(db: DbLike, id: string) {
  const rows = await db.delete(holdingNotes).where(eq(holdingNotes.id, id)).returning()
  return rows[0]
}
