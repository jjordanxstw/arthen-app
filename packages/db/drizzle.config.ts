import { defineConfig } from "drizzle-kit"
import { loadRootEnv } from "./src/load-env"

loadRootEnv()

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema/index.ts",
  out: "./migrations",
  casing: "snake_case",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5439/brand_dev",
  },
})
