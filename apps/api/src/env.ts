import { type ApiEnv, apiEnvSchema, DEV_FALLBACKS, parseEnv } from "@arthen/contracts/env"
import { createDb, type Db } from "@arthen/db"

export interface Bindings {
  HYPERDRIVE: Hyperdrive
  KV: KVNamespace
  R2: R2Bucket
  /** Payment slips + DB backups — bucket with no public exposure. */
  R2_PRIVATE: R2Bucket
  [key: string]: unknown
}

/** Parsed env + derived values the app reads everywhere. */
export interface Config extends ApiEnv {
  isProduction: boolean
  betterAuthSecret: string
  betterAuthUrl: string
  promptpayId: string
  promptpayAccountName: string
}

export function buildConfig(bindings: Bindings): Config {
  const env = parseEnv(apiEnvSchema, bindings as Record<string, string | undefined>)
  const isProduction = env.ENVIRONMENT === "production"
  return {
    ...env,
    isProduction,
    // In production the schema guarantees these; locally we fall back to
    // clearly-fake dev values so a fresh clone runs.
    betterAuthSecret: env.BETTER_AUTH_SECRET ?? DEV_FALLBACKS.BETTER_AUTH_SECRET,
    betterAuthUrl: env.BETTER_AUTH_URL ?? DEV_FALLBACKS.BETTER_AUTH_URL,
    promptpayId: env.PROMPTPAY_ID ?? DEV_FALLBACKS.PROMPTPAY_ID,
    promptpayAccountName: env.PROMPTPAY_ACCOUNT_NAME ?? DEV_FALLBACKS.PROMPTPAY_ACCOUNT_NAME,
  }
}

/**
 * One postgres client PER REQUEST — never cached across requests. Workers
 * forbid reusing I/O objects between request handlers ("Cannot perform I/O on
 * behalf of a different request"), and Hyperdrive makes per-request connection
 * setup cheap by pooling upstream. Callers dispose it via ctx.waitUntil.
 */
export function createRequestDb(bindings: Bindings): Db {
  return createDb(bindings.HYPERDRIVE.connectionString, { max: 5, fetchTypes: false })
}
