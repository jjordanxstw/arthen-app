import { formatMoney, type Money } from "../money"

/** Admin LINE: a new order just reserved its items and is awaiting payment. */
export function newOrderAdmin(input: {
  orderNumber: string
  total: Money
  itemSummary: string // e.g. "M ×1, L ×2"
  email: string
}): string {
  return [
    `New order ${input.orderNumber}`,
    `${input.itemSummary} — ${formatMoney(input.total)}`,
    `Customer: ${input.email}`,
    "Awaiting PromptPay transfer.",
  ].join("\n")
}

/** Admin LINE: a payment slip was uploaded and needs review. */
export function proofSubmittedAdmin(input: {
  orderNumber: string
  declaredAmount: Money | null
}): string {
  const amount = input.declaredAmount ? ` (declared ${formatMoney(input.declaredAmount)})` : ""
  return `Slip uploaded for ${input.orderNumber}${amount}. Review it in the admin.`
}

export interface DailySummarySize {
  size: string
  claimed: number
  quota: number | null
}

/** Admin LINE: the 02:00 ICT daily digest. */
export function dailySummaryAdmin(input: {
  dateLabel: string // "25 Aug 2026"
  perSize: DailySummarySize[]
  totalClaimed: number
  minQuantity: number | null
  proofsPending: number
  expiringSoonCount: number
}): string {
  const sizes = input.perSize
    .map((s) => `  ${s.size}: ${s.claimed}${s.quota !== null ? `/${s.quota}` : ""}`)
    .join("\n")
  const moq =
    input.minQuantity && input.minQuantity > 0
      ? `To MOQ: ${input.totalClaimed}/${input.minQuantity} (${Math.floor((input.totalClaimed / input.minQuantity) * 100)}%)`
      : `Total claimed: ${input.totalClaimed}`
  return [
    `Daily summary — ${input.dateLabel}`,
    "Claimed per size:",
    sizes,
    moq,
    `Slips awaiting review: ${input.proofsPending}`,
    `Orders expiring within 6h: ${input.expiringSoonCount}`,
  ].join("\n")
}

/** Admin LINE: the nightly backup failed and needs attention. */
export function backupFailedAdmin(input: { dateLabel: string; error: string }): string {
  return `Backup FAILED for ${input.dateLabel}: ${input.error}\nSee RUNBOOK.md — "Restore from backup".`
}

export interface EmailContent {
  subject: string
  text: string
}

/** Customer email: slip approved, order confirmed. */
export function orderConfirmedEmail(input: {
  orderNumber: string
  estimatedShipDate: string | null // already rendered for Asia/Bangkok
  orderUrl: string
}): EmailContent {
  const shipLine = input.estimatedShipDate
    ? `Estimated ship date: ${input.estimatedShipDate}.`
    : "We will let you know as soon as your order ships."
  return {
    subject: `Order ${input.orderNumber} confirmed`,
    text: [
      "Thank you — your payment has been verified and your order is confirmed.",
      shipLine,
      `Track your order any time: ${input.orderUrl}`,
    ].join("\n\n"),
  }
}

/** Customer email: slip rejected, one more upload allowed before the order is cancelled. */
export function proofRejectedEmail(input: {
  orderNumber: string
  reason: string
  payUrl: string
  /** How long the hold lasts from now. */
  retryMinutes: number
}): EmailContent {
  return {
    subject: `Action needed on order ${input.orderNumber}`,
    text: [
      `We could not verify the payment slip for order ${input.orderNumber}.`,
      `Reason: ${input.reason}`,
      `Please upload the correct slip within ${input.retryMinutes} minutes: ${input.payUrl}`,
      "If the next slip cannot be verified either, the order will be cancelled and your items released.",
    ].join("\n\n"),
  }
}

/** Customer email: the second slip was rejected too, so the order is cancelled. */
export function orderCancelledAfterRejectionEmail(input: {
  orderNumber: string
  reason: string
}): EmailContent {
  return {
    subject: `Order ${input.orderNumber} cancelled`,
    text: [
      `We could not verify the payment slip for order ${input.orderNumber}, so the order has been cancelled and its items released.`,
      `Reason: ${input.reason}`,
      "If you did transfer the money, reply to this email with the transfer time and amount and we will sort it out with you.",
    ].join("\n\n"),
  }
}

/** Customer email: order shipped with tracking. */
export function orderShippedEmail(input: {
  orderNumber: string
  carrier: string
  trackingNumber: string
  trackingUrl: string | null
  orderUrl: string
}): EmailContent {
  const trackLine = input.trackingUrl
    ? `Track the parcel: ${input.trackingUrl}`
    : `Tracking number: ${input.trackingNumber} (${input.carrier})`
  return {
    subject: `Order ${input.orderNumber} has shipped`,
    text: [
      `Your order is on its way with ${input.carrier}.`,
      `Tracking number: ${input.trackingNumber}`,
      trackLine,
      `Order status: ${input.orderUrl}`,
    ].join("\n\n"),
  }
}

/** Customer email: parcel delivered, ask for a review. */
export function reviewRequestEmail(input: {
  orderNumber: string
  productName: string
  reviewUrl: string
}): EmailContent {
  return {
    subject: `How is your ${input.productName}?`,
    text: [
      `Your order ${input.orderNumber} should have arrived by now.`,
      "If you have a minute, tell us how it fits and how it wears — it helps the next person choose their size.",
      `Leave a review: ${input.reviewUrl}`,
      "Reviews are read before they are shown, and only your first name appears.",
    ].join("\n\n"),
  }
}
