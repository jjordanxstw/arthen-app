import { AwsClient } from "aws4fetch"
import type { Bindings, Config } from "./env"

/**
 * Object storage with two modes:
 * - "s3": real R2 via presigned S3 URLs (production; requires R2_* creds).
 * - "dev": no creds — uploads go through this Worker's own /v1/dev/r2 routes
 *   into wrangler's local R2 emulation, and seed slips are served from the
 *   storefront's committed dev-media files. Client contract is identical.
 */
export interface Storage {
  readonly mode: "s3" | "dev"
  presignPut(key: string, mime: string, expiresSeconds: number): Promise<string>
  presignGet(key: string, expiresSeconds: number): Promise<string>
}

/** Keys that must never be reachable through the public CDN bucket. */
export const isPrivateKey = (key: string): boolean =>
  key.startsWith("proofs/") || key.startsWith("backups/")

export function createStorage(config: Config): Storage {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PRIVATE_BUCKET } =
    config
  if (R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY) {
    const client = new AwsClient({
      accessKeyId: R2_ACCESS_KEY_ID,
      secretAccessKey: R2_SECRET_ACCESS_KEY,
      service: "s3",
      region: "auto",
    })
    const base = `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`
    const bucketFor = (key: string) => (isPrivateKey(key) ? R2_PRIVATE_BUCKET : R2_BUCKET)
    const presign = async (key: string, method: string, expiresSeconds: number) => {
      const url = new URL(`${base}/${bucketFor(key)}/${key}`)
      url.searchParams.set("X-Amz-Expires", String(expiresSeconds))
      const signed = await client.sign(new Request(url, { method }), {
        aws: { signQuery: true },
      })
      return signed.url
    }
    return {
      mode: "s3",
      presignPut: (key, _mime, expires) => presign(key, "PUT", expires),
      presignGet: (key, expires) => presign(key, "GET", expires),
    }
  }

  return {
    mode: "dev",
    presignPut: (key) => Promise.resolve(`${config.betterAuthUrl}/v1/dev/r2/${key}`),
    presignGet: (key) =>
      Promise.resolve(
        key.startsWith("dev-seed/")
          ? `${config.STOREFRONT_URL}/dev-media/${key}`
          : `${config.betterAuthUrl}/v1/dev/r2/${key}`,
      ),
  }
}

const sanitize = (filename: string): string =>
  filename
    .toLowerCase()
    .replace(/[^a-z0-9.-]+/g, "-")
    .replace(/-+/g, "-")
    .slice(-80)

export const proofKey = (orderNumber: string, filename: string): string =>
  `proofs/${orderNumber}/${Date.now()}-${sanitize(filename)}`

export const mediaKey = (filename: string): string => {
  const d = new Date()
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0")
  return `media/${d.getUTCFullYear()}/${mm}/${Date.now()}-${sanitize(filename)}`
}

/** Gzip a string via the platform CompressionStream (backup cron). */
export async function gzip(text: string): Promise<ArrayBuffer> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"))
  return new Response(stream).arrayBuffer()
}

export type { Bindings }
