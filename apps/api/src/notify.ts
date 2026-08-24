import type { EmailMessage } from "@arthen/core"
import type { Config } from "./env"

/**
 * Side-effectful senders behind core's channel interfaces. Missing credentials
 * (local dev) log-and-skip instead of failing — notifications are best-effort
 * and must never break checkout.
 */
export interface Notifier {
  lineAdmin(text: string): Promise<void>
  email(message: EmailMessage): Promise<void>
}

export function createNotifier(config: Config): Notifier {
  return {
    async lineAdmin(text) {
      if (!config.LINE_CHANNEL_ACCESS_TOKEN || !config.LINE_ADMIN_USER_ID) {
        console.log(`[notify:line skipped] ${text.split("\n")[0]}`)
        return
      }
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
      if (!res.ok) {
        console.error(`LINE push failed: ${res.status} ${await res.text()}`)
      }
    },

    async email(message) {
      if (!config.RESEND_API_KEY || !config.RESEND_FROM) {
        console.log(`[notify:email skipped] to=${message.to} subject=${message.subject}`)
        return
      }
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.RESEND_API_KEY}`,
        },
        body: JSON.stringify({
          from: `ARTHEN <${config.RESEND_FROM}>`,
          to: [message.to],
          subject: message.subject,
          text: message.text,
        }),
      })
      if (!res.ok) {
        console.error(`Resend send failed: ${res.status} ${await res.text()}`)
      }
    },
  }
}
