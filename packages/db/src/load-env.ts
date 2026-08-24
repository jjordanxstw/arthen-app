import { existsSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

/**
 * Node-side tooling (drizzle-kit, seed, tests) reads the repo-root .env.
 * The API Worker never uses this — it gets its env from wrangler.
 */
export function loadRootEnv(): void {
  const here = dirname(fileURLToPath(import.meta.url))
  const envPath = join(here, "..", "..", "..", ".env")
  if (existsSync(envPath)) {
    process.loadEnvFile(envPath)
  }
}
