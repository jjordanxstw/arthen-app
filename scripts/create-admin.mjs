#!/usr/bin/env node
/**
 * Adds an admin user (there is deliberately no self-signup and no UI for
 * this). Usage:
 *   node scripts/create-admin.mjs email@example.com "a-strong-password" [owner|admin]
 * Runs against DATABASE_URL (local) — for production, run it with
 * DATABASE_URL set to the Neon pooled string (RUNBOOK.md "locked out").
 */
import { spawnSync } from "node:child_process"
import { join } from "node:path"

const [email, password, role = "admin"] = process.argv.slice(2)
if (!email || !password || password.length < 10 || !["owner", "admin"].includes(role)) {
  console.error("Usage: node scripts/create-admin.mjs <email> <password ≥10 chars> [owner|admin]")
  process.exit(1)
}

// Runs inside packages/db so tsx + better-auth resolve from its dependencies.
// The file is passed as a plain path: an inline `-e import("…")` loses its
// quotes going through cmd.exe on Windows and tsx then fails to parse it.
const result = spawnSync(
  "pnpm",
  ["--filter", "@arthen/db", "exec", "tsx", join("src", "create-admin-impl.ts")],
  {
    stdio: "inherit",
    shell: true,
    cwd: process.cwd(),
    env: {
      ...process.env,
      NEW_ADMIN_EMAIL: email,
      NEW_ADMIN_PASSWORD: password,
      NEW_ADMIN_ROLE: role,
    },
  },
)
process.exit(result.status ?? 1)
