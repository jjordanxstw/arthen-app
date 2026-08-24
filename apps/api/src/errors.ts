import type { ErrorEnvelope } from "@arthen/contracts"
import { AppError, type ErrorCode, isAppError } from "@arthen/core"
import type { Context } from "hono"
import { HTTPException } from "hono/http-exception"
import type { ContentfulStatusCode } from "hono/utils/http-status"

const STATUS_BY_CODE: Record<ErrorCode, ContentfulStatusCode> = {
  VALIDATION_ERROR: 400,
  NOT_FOUND: 404,
  OUT_OF_STOCK: 409,
  RATE_LIMITED: 429,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  ORDER_EXPIRED: 410,
  SELLING_CLOSED: 409,
  INVALID_TRANSITION: 409,
  INTERNAL: 500,
}

export const envelope = (code: ErrorCode, message: string, details?: unknown): ErrorEnvelope => ({
  error: { code, message, ...(details === undefined ? {} : { details }) },
})

/** Every error leaves the API in the spec §6 envelope — nothing else. */
export function onError(err: Error, c: Context): Response {
  if (isAppError(err)) {
    return c.json(envelope(err.code, err.message, err.details), STATUS_BY_CODE[err.code])
  }
  if (err instanceof HTTPException) {
    const code: ErrorCode =
      err.status === 401 ? "UNAUTHORIZED" : err.status === 403 ? "FORBIDDEN" : "INTERNAL"
    return c.json(
      envelope(code, err.message || "Request failed"),
      err.status as ContentfulStatusCode,
    )
  }
  console.error("Unhandled error:", err)
  return c.json(envelope("INTERNAL", "Something went wrong on our side"), 500)
}

export function notFound(c: Context): Response {
  return c.json(envelope("NOT_FOUND", `No route for ${c.req.method} ${c.req.path}`), 404)
}

export { AppError }
