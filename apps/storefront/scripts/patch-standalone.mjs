#!/usr/bin/env node
/**
 * Runs between `next build` and `opennextjs-cloudflare build`.
 *
 * Next's server contains a lazy `require('sharp')` (image-optimizer). This
 * storefront never optimizes images in the Worker — the custom Cloudflare
 * loader does (image-loader.ts) — but the require still resolves through
 * pnpm's virtual store into sharp's native binaries, which cannot be bundled
 * for workerd. Rewrite that one call site to throw lazily instead.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const ROOT = join(process.cwd(), ".next", "standalone")
const TARGET = join("next", "dist", "server", "image-optimizer.js")
const NEEDLE = "require('sharp')"
const REPLACEMENT =
  "(() => { throw new Error('sharp is unavailable in the Worker runtime; images are transformed by Cloudflare (image-loader.ts)') })()"

function* walk(dir) {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry)
    if (statSync(p).isDirectory()) yield* walk(p)
    else if (p.endsWith(TARGET)) yield p
  }
}

let patched = 0
for (const file of walk(ROOT)) {
  const source = readFileSync(file, "utf8")
  if (!source.includes(NEEDLE)) continue
  writeFileSync(file, source.replaceAll(NEEDLE, REPLACEMENT))
  patched++
  console.log(`patched sharp require: ${file}`)
}
if (patched === 0) {
  console.log("patch-standalone: nothing to patch (already patched or Next changed shape)")
}
