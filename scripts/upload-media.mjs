#!/usr/bin/env node
/**
 * Uploads everything in apps/storefront/public/dev-media/** to the R2 bucket,
 * preserving keys — run once during production setup (SETUP.md §12) so the
 * seeded image keys resolve on the CDN. Requires R2_* values in .env.
 */
import { createHash } from "node:crypto"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative, sep } from "node:path"
import { AwsClient } from "aws4fetch"

try {
  process.loadEnvFile(join(process.cwd(), ".env"))
} catch {
  // fine — rely on the process env
}

const {
  R2_ACCOUNT_ID,
  R2_ACCESS_KEY_ID,
  R2_SECRET_ACCESS_KEY,
  R2_BUCKET = "brand-assets",
} = process.env
if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) {
  console.error(
    "R2_ACCOUNT_ID / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY missing — see SETUP.md §4.",
  )
  process.exit(1)
}

const ROOT = join(process.cwd(), "apps", "storefront", "public", "dev-media")
const MIME = {
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  woff2: "font/woff2",
}

const client = new AwsClient({
  accessKeyId: R2_ACCESS_KEY_ID,
  secretAccessKey: R2_SECRET_ACCESS_KEY,
  service: "s3",
  region: "auto",
})
const endpoint = `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${R2_BUCKET}`

function* walk(dir) {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry)
    if (statSync(p).isDirectory()) yield* walk(p)
    else yield p
  }
}

let uploaded = 0
for (const file of walk(ROOT)) {
  const key = relative(ROOT, file).split(sep).join("/")
  // Dev fixtures (fake slips) must never land in the public production bucket.
  if (key.startsWith("dev-seed/")) continue
  const body = readFileSync(file)
  const ext = file.slice(file.lastIndexOf(".") + 1).toLowerCase()
  const res = await client.fetch(`${endpoint}/${key}`, {
    method: "PUT",
    headers: { "Content-Type": MIME[ext] ?? "application/octet-stream" },
    body,
  })
  if (!res.ok) {
    console.error(`FAILED ${key}: ${res.status} ${await res.text()}`)
    process.exit(1)
  }
  uploaded++
  console.log(
    `↑ ${key} (${body.length} bytes, md5 ${createHash("md5").update(body).digest("hex").slice(0, 8)})`,
  )
}
console.log(`\n${uploaded} objects uploaded to r2://${R2_BUCKET}`)
