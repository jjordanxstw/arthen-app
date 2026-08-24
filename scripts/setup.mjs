#!/usr/bin/env node
/**
 * One-shot local setup from a clean clone: env file, database container,
 * migrations, seed. Run as `pnpm run setup` (after `pnpm install`).
 */
import { execSync } from "node:child_process"
import { copyFileSync, existsSync } from "node:fs"

const run = (cmd) => {
  console.log(`\n$ ${cmd}`)
  execSync(cmd, { stdio: "inherit" })
}

console.log("── Arthen local setup ──")

if (!existsSync(".env")) {
  copyFileSync(".env.example", ".env")
  console.log("Created .env from .env.example (defaults work for local dev).")
} else {
  console.log(".env already exists — leaving it untouched.")
}

try {
  execSync("docker info", { stdio: "ignore" })
} catch {
  console.error("\nDocker is not running. Start Docker Desktop, then re-run `pnpm run setup`.")
  process.exit(1)
}

run("docker compose up -d db")

process.stdout.write("Waiting for Postgres to be healthy")
const deadline = Date.now() + 60_000
for (;;) {
  let status = ""
  try {
    status = execSync("docker inspect --format={{.State.Health.Status}} arthen-db", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim()
  } catch {
    // container may not exist yet
  }
  if (status === "healthy") break
  if (Date.now() > deadline) {
    console.error("\nPostgres did not become healthy within 60s. Check `docker compose logs db`.")
    process.exit(1)
  }
  process.stdout.write(".")
  await new Promise((r) => setTimeout(r, 1000))
}
console.log(" ready.")

run("pnpm db:migrate")
run("pnpm db:seed")

console.log(`
── Setup complete ──
  pnpm dev        start api (8787) + storefront (3000) + admin (5173)
  pnpm test       run all tests (db tests use the running container)
`)
