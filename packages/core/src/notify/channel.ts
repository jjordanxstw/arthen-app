/**
 * Notification seams. Templates (below) are pure; the side-effectful senders
 * (LINE push, Resend email) live in the API app and implement these interfaces.
 */
export interface NotifyMessage {
  text: string
}

export interface NotifyChannel {
  readonly name: string
  send(message: NotifyMessage): Promise<void>
}

export interface EmailMessage {
  to: string
  subject: string
  text: string
}

export interface EmailChannel {
  readonly name: string
  send(message: EmailMessage): Promise<void>
}
