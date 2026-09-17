import * as Sentry from "@sentry/cloudflare"
import { buildDeps, createApp } from "./app"
import { runScheduled } from "./cron"
import type { Bindings } from "./env"
import { adminRoutes } from "./routes/admin"
import { analyticsRoutes } from "./routes/analytics"
import { checkoutRoutes } from "./routes/checkout"
import { devR2Routes } from "./routes/dev-r2"
import { publicRoutes } from "./routes/public"

const app = createApp()
  .route("/v1", publicRoutes)
  .route("/v1", checkoutRoutes)
  .route("/v1/admin", adminRoutes)
  .route("/v1/admin/analytics", analyticsRoutes)
  .route("/v1/dev/r2", devR2Routes)

/** Consumed by the storefront/admin via hono/client for end-to-end types. */
export type AppType = typeof app

const handler = {
  fetch: app.fetch,
  async scheduled(controller: ScheduledController, env: Bindings, ctx: ExecutionContext) {
    const { deps, dispose } = buildDeps(env)
    ctx.waitUntil(runScheduled(controller.cron, deps, env).finally(() => dispose?.()))
  },
} satisfies ExportedHandler<Bindings>

export default Sentry.withSentry(
  (env: Bindings) => ({
    dsn: typeof env.SENTRY_DSN === "string" && env.SENTRY_DSN ? env.SENTRY_DSN : undefined,
    tracesSampleRate: 0.05,
    sendDefaultPii: false,
  }),
  handler,
)
