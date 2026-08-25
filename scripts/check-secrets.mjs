#!/usr/bin/env node
/**
 * Scans build output for strings that must never ship. Two tiers:
 *
 * - CLIENT bundles (everything a browser can download): fails on sk_/skey_
 *   key shapes, the literal PromptPay ID, and the words SECRET/PRIVATE —
 *   nothing secret belongs in a client bundle, not even the name of one.
 * - SERVER bundles (Worker code, never served): fails on value-shaped
 *   secrets (sk_/skey_ keys, the PromptPay ID). The bare words SECRET/PRIVATE
 *   appear legitimately there as env-variable *names* inside framework code.
 *
 * Exits non-zero on any hit. Run after `pnpm build`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"

const root = process.cwd()

const CLIENT_DIRS = ["apps/storefront/.open-next/assets", "apps/admin/dist"]
const SERVER_DIRS = ["apps/storefront/.open-next/server-functions", "apps/api/dist"]

const SCAN_EXT = new Set([".js", ".mjs", ".cjs", ".html", ".css", ".json", ".txt"])

const valuePatterns = [
  { name: "sk_ key", re: /\bsk_[a-zA-Z0-9]{8,}/ },
  { name: "skey_ key", re: /\bskey_[a-zA-Z0-9]{8,}/ },
]
// Known framework-internal identifiers that contain the flagged words but are
// part of the framework's own client runtime, not anything of ours leaking.
const KNOWN_SAFE = [/__PRIVATE_NEXTJS_INTERNALS_TREE/g]

const clientOnlyPatterns = [
  { name: "SECRET literal", re: /SECRET/ },
  { name: "PRIVATE literal", re: /PRIVATE/ },
]

// The real PromptPay ID must never appear in any bundle (the QR payload is
// generated at request time in the API, never inlined).
const promptpayId = readPromptpayId()
if (promptpayId && !/^0{4,}|^00660{5,}/.test(promptpayId)) {
  valuePatterns.push({ name: "PromptPay ID", re: new RegExp(escapeRe(promptpayId)) })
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

function context(content, idx) {
  return content
    .slice(Math.max(0, idx - 30), idx + 40)
    .replace(/\s+/g, " ")
    .trim()
}

let hits = 0
let scanned = 0

function scan(dirs, patterns, tier) {
  for (const dir of dirs) {
    const full = join(root, dir)
    if (!existsSync(full)) continue
    for (const file of walk(full)) {
      const ext = file.slice(file.lastIndexOf("."))
      if (!SCAN_EXT.has(ext)) continue
      scanned++
      let content = readFileSync(file, "utf8")
      for (const safe of KNOWN_SAFE) content = content.replace(safe, "")
      for (const { name, re } of patterns) {
        const m = content.match(re)
        if (m) {
          hits++
          console.error(
            `HIT [${tier}:${name}] ${relative(root, file)} — "…${context(content, m.index)}…"`,
          )
        }
      }
    }
  }
}

const anyOutput = [...CLIENT_DIRS, ...SERVER_DIRS].some((d) => existsSync(join(root, d)))
if (!anyOutput) {
  console.error("check:secrets — no build output found. Run `pnpm build` first.")
  process.exit(1)
}

scan(CLIENT_DIRS, [...valuePatterns, ...clientOnlyPatterns], "client")
scan(SERVER_DIRS, valuePatterns, "server")

if (hits > 0) {
  console.error(`\ncheck:secrets FAILED — ${hits} hit(s) across ${scanned} files.`)
  process.exit(1)
}
console.log(`check:secrets OK — ${scanned} files clean (client + server bundles)`)
