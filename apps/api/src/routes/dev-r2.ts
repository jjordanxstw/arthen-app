import { AppError } from "@arthen/core"
import type { Context } from "hono"
import { Hono } from "hono"
import type { AppEnv } from "../app"
import { isPrivateKey } from "../r2"

/**
 * Local-only object storage relay. Without R2 API credentials, presigned URLs
 * cannot exist — so in development the "presigned" URLs point here, backed by
 * wrangler's local R2 emulation. Production requests 404 (routes guarded).
 */
export const devR2Routes = new Hono<AppEnv>()

devR2Routes.use("*", async (c, next) => {
  if (c.get("config").isProduction) {
    throw new AppError("NOT_FOUND", "Not available in production")
  }
  await next()
})

// Same prefix split as production: private keys land in the private bucket.
const bucketFor = (c: Context<AppEnv>, key: string) =>
  isPrivateKey(key) ? c.env.R2_PRIVATE : c.env.R2

devR2Routes.put("/:key{.+}", async (c) => {
  const key = c.req.param("key")
  await bucketFor(c, key).put(key, await c.req.arrayBuffer(), {
    httpMetadata: { contentType: c.req.header("content-type") ?? "application/octet-stream" },
  })
  return c.json({ ok: true, key }, 201)
})

devR2Routes.get("/:key{.+}", async (c) => {
  const key = c.req.param("key")
  const object = await bucketFor(c, key).get(key)
  if (!object) throw new AppError("NOT_FOUND", "Object not found")
  return new Response(object.body, {
    headers: {
      "Content-Type": object.httpMetadata?.contentType ?? "application/octet-stream",
      "Cache-Control": "no-store",
    },
  })
})
