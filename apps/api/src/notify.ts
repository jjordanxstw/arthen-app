import type { EmailMessage } from "@arthen/core"
import type { DbLike } from "@arthen/db"
import { recordNotification } from "@arthen/db"
import type { Config } from "./env"

/**
 * Side-effectful senders behind core's channel interfaces.
 *
 * Fail-soft: missing credentials (local dev) skip, a provider error logs —
 * notifications are best-effort and must never break checkout. What changed
 * is that every attempt now leaves a row in `notifications`, with the rendered
 * body, so "fail-soft" no longer means "fail silent" and the order sheet can
 * offer a resend.
 */

/** Which order and which template a message belongs to, for the log. */
export interface NotifyMeta {
  template: string
  orderId?: string | null
  /** Set when this send is a retry of an earlier logged one. */
  resendOf?: string | null
}

export interface Notifier {
  lineAdmin(text: string, meta?: NotifyMeta): Promise<void>
  email(message: EmailMessage, meta?: NotifyMeta): Promise<void>
}

type Outcome = { status: "sent" | "failed" | "skipped"; error?: string }

export function createNotifier(config: Config, db?: DbLike): Notifier {
  const log = async (
    channel: "email" | "line",
    recipient: string,
    subject: string | null,
    body: string,
    outcome: Outcome,
    meta: NotifyMeta | undefined,
  ) => {
    if (!db) return
    await recordNotification(db, {
      channel,
      template: meta?.template ?? "unknown",
      recipient,
      subject,
      body,
      status: outcome.status,
      error: outcome.error ?? null,
      orderId: meta?.orderId ?? null,
      resendOf: meta?.resendOf ?? null,
    })
  }

  return {
    async lineAdmin(text, meta) {
      const recipient = config.LINE_ADMIN_USER_ID ?? "admin"
      let outcome: Outcome
      if (!config.LINE_CHANNEL_ACCESS_TOKEN || !config.LINE_ADMIN_USER_ID) {
        console.log(`[notify:line skipped] ${text.split("\n")[0]}`)
        outcome = { status: "skipped", error: "LINE not configured" }
      } else {
        try {
          const res = await fetch("https://api.line.me/v2/bot/message/push", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${config.LINE_CHANNEL_ACCESS_TOKEN}`,
            },
            body: JSON.stringify({
              to: config.LINE_ADMIN_USER_ID,
              messages: [{ type: "text", text: text.slice(0, 4900) }],
            }),
          })
          if (res.ok) outcome = { status: "sent" }
          else {
            const detail = `${res.status} ${await res.text()}`
            console.error(`LINE push failed: ${detail}`)
            outcome = { status: "failed", error: detail.slice(0, 500) }
          }
        } catch (error) {
          outcome = { status: "failed", error: String(error).slice(0, 500) }
        }
      }
      await log("line", recipient, null, text, outcome, meta)
    },

    async email(message, meta) {
      let outcome: Outcome
      if (!config.RESEND_API_KEY || !config.RESEND_FROM) {
        console.log(`[notify:email skipped] to=${message.to} subject=${message.subject}`)
        outcome = { status: "skipped", error: "Resend not configured" }
      } else {
        try {
          const res = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${config.RESEND_API_KEY}`,
            },
            body: JSON.stringify({
              from: `arthen <${config.RESEND_FROM}>`,
              to: [message.to],
              subject: message.subject,
              text: message.text,
            }),
          })
          if (res.ok) outcome = { status: "sent" }
          else {
            const detail = `${res.status} ${await res.text()}`
            console.error(`Resend send failed: ${detail}`)
            outcome = { status: "failed", error: detail.slice(0, 500) }
          }
        } catch (error) {
          outcome = { status: "failed", error: String(error).slice(0, 500) }
        }
      }
      await log("email", message.to, message.subject, message.text, outcome, meta)
    },
  }
}
