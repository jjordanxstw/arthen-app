export const ERROR_CODES = [
  "VALIDATION_ERROR",
  "NOT_FOUND",
  "OUT_OF_STOCK",
  "RATE_LIMITED",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "ORDER_EXPIRED",
  "SELLING_CLOSED",
  "INVALID_TRANSITION",
  "INTERNAL",
] as const

export type ErrorCode = (typeof ERROR_CODES)[number]

/**
 * Domain error carried across every layer. The API maps it onto the
 * `{ error: { code, message, details? } }` envelope; nothing else may
 * invent error codes.
 */
export class AppError extends Error {
  readonly code: ErrorCode
  readonly details: unknown

  constructor(code: ErrorCode, message: string, details?: unknown) {
    super(message)
    this.name = "AppError"
    this.code = code
    this.details = details
  }
}

export const isAppError = (e: unknown): e is AppError => e instanceof AppError
