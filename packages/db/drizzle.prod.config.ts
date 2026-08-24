import { defineConfig } from "drizzle-kit"
import { loadRootEnv } from "./src/load-env"

loadRootEnv()

const url = process.env.DATABASE_URL_PROD
if (!url) {
  throw new Error(
    "DATABASE_URL_PROD is not set. Use the Neon *direct* (non-pooled) connection string for migrations — see DEPLOY.md.",
  )
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema/index.ts",
  out: "./migrations",
  casing: "snake_case",
  dbCredentials: { url },
})
