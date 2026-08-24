import type { Money } from "../money"

export interface PaymentIntent {
  provider: string
  ref: string | null
  method: string
  amount: Money
  qrPayload?: string
  redirectUrl?: string
  expiresAt: Date | null
}

export interface CreatePaymentInput {
  orderNumber: string
  amount: Money
}

export interface WebhookEvent {
  eventId: string
  ref: string
  status: string
}

/**
 * The seam future card providers (e.g. Omise) plug into. PromptPay implements
 * only createPayment; a webhook-capable provider adds verifyWebhook/getPayment
 * without any change to order logic.
 */
export interface PaymentProvider {
  readonly name: string
  createPayment(input: CreatePaymentInput): Promise<PaymentIntent>
  verifyWebhook?(raw: string, headers: Record<string, string>): Promise<WebhookEvent | null>
  getPayment?(ref: string): Promise<{ status: string; amount: Money }>
}
