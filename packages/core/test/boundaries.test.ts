import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

/**
 * The dependency rule, enforced: packages/core imports nothing from any
 * framework — only relative modules (and zod, if ever needed). This is what
 * keeps the domain portable across Workers, Node, and the browser.
 */
const SRC_DIR = fileURLToPath(new URL("../src", import.meta.url))

const FORBIDDEN = [
  /^hono(\/|$)/,
  /^react(-dom|-server-dom)?(\/|$)/,
  /^next(\/|$)/,
  /^drizzle/,
  /^postgres(\/|$)/,
  /^pg(\/|$)/,
  /^@cloudflare\//,
]

const ALLOWED_BARE = new Set(["zod"])

function* walk(dir: string): Generator<string> {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) yield* walk(path)
    else if (path.endsWith(".ts")) yield path
  }
}

function importSpecifiers(source: string): string[] {
  const specs: string[] = []
  const re =
    /(?:^|\n)\s*(?:import|export)[^"'\n]*?from\s*["']([^"']+)["']|import\s*\(\s*["']([^"']+)["']\s*\)|require\s*\(\s*["']([^"']+)["']\s*\)/g
  for (const match of source.matchAll(re)) {
    const spec = match[1] ?? match[2] ?? match[3]
    if (spec) specs.push(spec)
  }
  return specs
}

describe("core boundaries", () => {
  it("imports no framework — every specifier is relative (or zod)", () => {
    const violations: string[] = []
    for (const file of walk(SRC_DIR)) {
      const source = readFileSync(file, "utf8")
      for (const spec of importSpecifiers(source)) {
        const forbidden = FORBIDDEN.some((re) => re.test(spec))
        const relative = spec.startsWith("./") || spec.startsWith("../")
        if (forbidden || (!relative && !ALLOWED_BARE.has(spec))) {
          violations.push(`${file} imports "${spec}"`)
        }
      }
    }
    expect(violations, violations.join("\n")).toEqual([])
  })

  it("actually scanned the domain sources", () => {
    const files = [...walk(SRC_DIR)]
    expect(files.length).toBeGreaterThanOrEqual(12)
  })
})
