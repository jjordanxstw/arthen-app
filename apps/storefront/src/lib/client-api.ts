"use client"

import type {
  CheckoutRequest,
  CheckoutResponse,
  CustomerReview,
  DiscountQuoteResponse,
  ErrorEnvelope,
  PaymentView,
  PresignResponse,
  QuoteResponse,
  ReviewContext,
  SubscribeRequest,
} from "@arthen/contracts"
import { API_URL } from "./env"

export class ApiError extends Error {
  readonly code: string
  readonly details: unknown
  constructor(code: string, message: string, details?: unknown) {
    super(message)
    this.name = "ApiError"
    this.code = code
    this.details = details
  }
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const envelope = (await res.json().catch(() => null)) as ErrorEnvelope | null
    throw new ApiError(
      envelope?.error.code ?? "INTERNAL",
      envelope?.error.message ?? `Request failed (${res.status})`,
      envelope?.error.details,
    )
  }
  return res.json() as Promise<T>
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, { cache: "no-store" })
  if (!res.ok) {
    const envelope = (await res.json().catch(() => null)) as ErrorEnvelope | null
    throw new ApiError(
      envelope?.error.code ?? "INTERNAL",
      envelope?.error.message ?? `Request failed (${res.status})`,
      envelope?.error.details,
    )
  }
  return res.json() as Promise<T>
}

/** What the review page shows before its form; NOT_FOUND when the link is not theirs. */
export const fetchReviewContext = (orderNumber: string, token: string): Promise<ReviewContext> =>
  getJson(
    `/v1/reviews/context?order=${encodeURIComponent(orderNumber)}&t=${encodeURIComponent(token)}`,
  )

export const submitReview = (body: CustomerReview): Promise<{ ok: boolean }> =>
  post("/v1/reviews", body)

export const submitCheckout = (body: CheckoutRequest): Promise<CheckoutResponse> =>
  post("/v1/checkout", body)

export const requestQuote = (items: { variantId: string; qty: number }[]): Promise<QuoteResponse> =>
  post("/v1/checkout/quote", { items })

/** Prices a promo code against the cart. Throws an ApiError naming why not. */
export const requestDiscount = (
  items: { variantId: string; qty: number }[],
  code: string,
): Promise<DiscountQuoteResponse> => post("/v1/checkout/discount", { items, code })

export const subscribe = (body: SubscribeRequest): Promise<{ ok: boolean }> =>
  post("/v1/subscribe", body)

export interface PayAccessInput {
  token?: string
  email?: string
}

export const presignProof = (
  orderNumber: string,
  access: PayAccessInput,
  file: { filename: string; mime: string; sizeBytes: number },
): Promise<PresignResponse> =>
  post(`/v1/checkout/${orderNumber}/proof/presign`, { ...file, ...access })

export const submitProof = (
  orderNumber: string,
  access: PayAccessInput,
  body: { key: string; declaredAmountMinor?: number },
): Promise<PaymentView> => post(`/v1/checkout/${orderNumber}/proof`, { ...body, ...access })

/** PUT with progress callbacks (fetch has no upload progress). */
export function uploadWithProgress(
  url: string,
  file: File,
  onProgress: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open("PUT", url)
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream")
    xhr.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100))
      }
    })
    xhr.addEventListener("load", () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve()
      else reject(new Error(`Upload failed (${xhr.status})`))
    })
    xhr.addEventListener("error", () => reject(new Error("Upload failed — network error")))
    xhr.send(file)
  })
}

export const clientFetchAvailability = async (variantId: string) => {
  const res = await fetch(`${API_URL}/v1/catalog/variants/${variantId}/availability`)
  if (!res.ok) return null
  return res.json() as Promise<{ variantId: string; available: number | null; isSoldOut: boolean }>
}
