#!/usr/bin/env node
/**
 * Enforces the design-token rule: no hardcoded colour/spacing/font-size values
 * in any stylesheet outside packages/ui/src/tokens.css. Exits non-zero on hits.
 */
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative, sep } from "node:path"

const root = process.cwd()
const TOKENS_FILE = join("packages", "ui", "src", "tokens.css")

const SKIP_DIRS = new Set([
  "node_modules",
  "dist",
  ".next",
  ".open-next",
  ".turbo",
  ".wrangler",
  ".git",
])

const rules = [
  { name: "hex colour", re: /#[0-9a-fA-F]{3,8}\b/g },
  { name: "colour function", re: /\b(?:rgb|rgba|hsl|hsla|oklch|oklab|lab|lch)\(/g },
  // px values other than 0px / 1px (1px hairlines allowed via --border-width only)
  { name: "px length", re: /\b(?!0px|1px)\d+(?:\.\d+)?px\b/g },
  { name: "rem length", re: /\b\d+(?:\.\d+)?rem\b/g },
]

function* walk(dir) {
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue
    const p = join(dir, entry)
    const st = statSync(p)
    if (st.isDirectory()) yield* walk(p)
    else if (p.endsWith(".css")) yield p
  }
}

let hits = 0
for (const file of walk(root)) {
  const rel = relative(root, file)
  if (rel === TOKENS_FILE || rel.split(sep).join("/") === TOKENS_FILE.split(sep).join("/")) continue
  const lines = readFileSync(file, "utf8").split("\n")
  lines.forEach((line, i) => {
    if (line.includes("token-check-ignore")) return
    if (/@media|@container|@supports/.test(line)) return // structural breakpoints
    for (const { name, re } of rules) {
      re.lastIndex = 0
      if (re.test(line) && !line.includes("var(--")) {
        hits++
        console.error(`TOKEN VIOLATION [${name}] ${rel}:${i + 1}  ${line.trim()}`)
      }
    }
  })
}

if (hits > 0) {
  console.error(`\ncheck-tokens FAILED — ${hits} hardcoded visual value(s) outside tokens.css.`)
  process.exit(1)
}
console.log("check-tokens OK — no hardcoded visual values outside tokens.css")
