import { PaymentRegistry, PromptPayProvider } from "@arthen/core"
import type { Db } from "@arthen/db"
import { Hono } from "hono"
import { cors } from "hono/cors"
import { type AdminUser, type Auth, createAuth } from "./auth"
import { type Bindings, buildConfig, type Config, createRequestDb } from "./env"
import { notFound, onError } from "./errors"
import { securityHeaders } from "./middleware/security"
import { createNotifier, type Notifier } from "./notify"
import { createStorage, type Storage } from "./r2"

export interface Deps {
  db: Db
  config: Config
  auth: Auth
  notifier: Notifier
  storage: Storage
  registry: PaymentRegistry
}

export interface ResolvedDeps {
  deps: Deps
  /** Closes per-request resources (the db connection). Absent in tests. */
  dispose?: () => Promise<void>
}

export type DepsResolver = (bindings: Bindings) => ResolvedDeps

export type AppEnv = {
  Bindings: Bindings
  Variables: Deps & { adminUser: AdminUser }
}

/**
 * Fresh deps per request. The db client MUST NOT outlive the request —
 * Workers forbid cross-request I/O reuse — so it is created here and closed
 * by the middleware below after the response is sent.
 */
export function buildDeps(bindings: Bindings): ResolvedDeps {
  const config = buildConfig(bindings)
  const db = createRequestDb(bindings)
  return {
    deps: {
      db,
      config,
      auth: createAuth(db, config),
      notifier: createNotifier(config, db),
      storage: createStorage(config),
      registry: new PaymentRegistry().register(
        new PromptPayProvider({ promptpayId: config.promptpayId }),
      ),
    },
    dispose: () => db.$client.end({ timeout: 5 }),
  }
}

export function createApp(resolve: DepsResolver = buildDeps) {
  const app = new Hono<AppEnv>()

  app.onError(onError)
  app.notFound(notFound)
  app.use("*", securityHeaders)

  app.use("*", async (c, next) => {
    const { deps, dispose } = resolve(c.env)
    c.set("db", deps.db)
    c.set("config", deps.config)
    c.set("auth", deps.auth)
    c.set("notifier", deps.notifier)
    c.set("storage", deps.storage)
    c.set("registry", deps.registry)
    try {
      await next()
    } finally {
      // After the response streams out; waitUntil keeps the worker alive.
      if (dispose) c.executionCtx.waitUntil(dispose())
    }
  })

  app.use(
    "*",
    cors({
      origin: (origin, c) => {
        const config = c.get("config") as Config
        const allowed = [config.STOREFRONT_URL, config.ADMIN_URL].map((u) => new URL(u).origin)
        return allowed.includes(origin) ? origin : null
      },
      credentials: true,
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowHeaders: ["Content-Type", "Authorization"],
      maxAge: 86400,
    }),
  )

  return app
}
