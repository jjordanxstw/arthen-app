import { desc, eq } from "drizzle-orm"
import type { DbLike } from "../client"
import { notifications } from "../schema"

export interface NotificationRecord {
  channel: "email" | "line"
  template: string
  recipient: string
  subject?: string | null
  body: string
  status: "sent" | "failed" | "skipped"
  error?: string | null
  orderId?: string | null
  resendOf?: string | null
}

/** Best-effort: a failed log write must never fail the send it describes. */
export async function recordNotification(db: DbLike, input: NotificationRecord): Promise<void> {
  try {
    await db.insert(notifications).values({
      channel: input.channel,
      template: input.template,
      recipient: input.recipient,
      subject: input.subject ?? null,
      body: input.body,
      status: input.status,
      error: input.error ?? null,
      orderId: input.orderId ?? null,
      resendOf: input.resendOf ?? null,
    })
  } catch (error) {
    console.warn("notification log write failed", error)
  }
}

export async function listNotificationsForOrder(db: DbLike, orderId: string) {
  return db
    .select()
    .from(notifications)
    .where(eq(notifications.orderId, orderId))
    .orderBy(desc(notifications.createdAt))
}

export async function getNotification(db: DbLike, id: string) {
  const rows = await db.select().from(notifications).where(eq(notifications.id, id)).limit(1)
  return rows[0] ?? null
}

export async function listRecentNotifications(db: DbLike, page: number, pageSize: number) {
  return db
    .select()
    .from(notifications)
    .orderBy(desc(notifications.createdAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize)
}
