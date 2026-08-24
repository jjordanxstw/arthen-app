#!/usr/bin/env node
/**
 * Scans built client/worker bundles for strings that must never ship.
 * Exits non-zero on any hit. Run after `pnpm build`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"

const root = process.cwd()

const SCAN_DIRS = ["apps/storefront/.open-next", "apps/admin/dist", "apps/api/dist"].filter((d) =>
  existsSync(join(root, d)),
)

const SCAN_EXT = new Set([".js", ".mjs", ".cjs", ".html", ".css", ".json", ".txt", ".map"])

const patterns = [
  { name: "sk_ key", re: /\bsk_[a-zA-Z0-9]{8,}/ },
  { name: "skey_ key", re: /\bskey_[a-zA-Z0-9]{8,}/ },
  { name: "SECRET literal", re: /SECRET/ },
  { name: "PRIVATE literal", re: /PRIVATE/ },
]

// The real PromptPay ID must never appear in a client bundle (the QR payload is
// fetched at runtime, never inlined). Read it from env / .env if configured.
const promptpayId = readPromptpayId()
if (promptpayId) {
  patterns.push({ name: "PromptPay ID", re: new RegExp(escapeRe(promptpayId)) })
}

function readPromptpayId() {
  if (process.env.PROMPTPAY_ID) return process.env.PROMPTPAY_ID
  const envFile = join(root, ".env")
  if (!existsSync(envFile)) return null
  const m = readFileSync(envFile, "utf8").match(/^PROMPTPAY_ID\s*=\s*"?([^"\r\n]+)"?/m)
  return m ? m[1].trim() : null
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

function* walk(dir) {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry)
    const st = statSync(p)
    if (st.isDirectory()) yield* walk(p)
    else yield p
  }
}

let hits = 0
let scanned = 0

if (SCAN_DIRS.length === 0) {
  console.error("check:secrets — no build output found. Run `pnpm build` first.")
  process.exit(1)
}

for (const dir of SCAN_DIRS) {
  for (const file of walk(join(root, dir))) {
    const ext = file.slice(file.lastIndexOf("."))
    if (!SCAN_EXT.has(ext)) continue
    scanned++
    const content = readFileSync(file, "utf8")
    for (const { name, re } of patterns) {
      const m = content.match(re)
      if (m) {
        hits++
        console.error(`HIT [${name}] ${relative(root, file)} — "…${context(content, m.index)}…"`)
      }
    }
  }
}

function context(content, idx) {
  return content
    .slice(Math.max(0, idx - 30), idx + 40)
    .replace(/\s+/g, " ")
    .trim()
}

if (hits > 0) {
  console.error(`\ncheck:secrets FAILED — ${hits} hit(s) across ${scanned} files.`)
  process.exit(1)
}
console.log(`check:secrets OK — ${scanned} files clean in: ${SCAN_DIRS.join(", ")}`)
