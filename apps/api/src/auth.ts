import { AppError } from "@arthen/core"
import { type Db, schema, writeAudit } from "@arthen/db"
import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { APIError, createAuthMiddleware } from "better-auth/api"
import { twoFactor } from "better-auth/plugins"
import type { MiddlewareHandler } from "hono"
import type { Config } from "./env"

export function createAuth(db: Db, config: Config) {
  const apiHost = new URL(config.betterAuthUrl).hostname
  const rootDomain = apiHost.split(".").slice(-2).join(".")
  return betterAuth({
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
        twoFactor: schema.twoFactor,
      },
    }),
    plugins: [twoFactor({ issuer: "ARTHEN Admin" })],
    secret: config.betterAuthSecret,
    baseURL: config.betterAuthUrl,
    basePath: "/v1/admin/auth",
    trustedOrigins: [config.STOREFRONT_URL, config.ADMIN_URL],
    // No self-signup, ever. The seed creates the owner; more admins are added
    // with scripts/create-admin (see RUNBOOK.md).
    emailAndPassword: { enabled: true, disableSignUp: true },
    user: {
      additionalFields: {
        role: { type: "string", input: false, defaultValue: "admin" },
      },
    },
    hooks: {
      // Failed sign-ins never create a session, so the database hook below
      // cannot see them — this is where a password-guessing burst shows up.
      after: createAuthMiddleware(async (ctx) => {
        if (!ctx.path.startsWith("/sign-in")) return
        if (!(ctx.context.returned instanceof APIError)) return
        try {
          await writeAudit(db, {
            actorId: null,
            actorEmail: String((ctx.body as { email?: unknown })?.email ?? ""),
            action: "auth.sign_in_failed",
            entityType: "session",
            ip: ctx.request?.headers.get("cf-connecting-ip") ?? undefined,
          })
        } catch (error) {
          console.warn("audit auth.sign_in_failed failed", error)
        }
      }),
    },
    databaseHooks: {
      session: {
        create: {
          after: async (session) => {
            // Who signed in, from where — the mutation audit trail misses this.
            try {
              await writeAudit(db, {
                actorId: session.userId,
                actorEmail: "",
                action: "auth.sign_in",
                entityType: "session",
                entityId: session.id,
                ip: session.ipAddress ?? undefined,
              })
            } catch (error) {
              console.warn("audit auth.sign_in failed", error)
            }
          },
        },
      },
    },
    advanced: config.isProduction
      ? {
          // admin.domain.com and api.domain.com share the session cookie.
          crossSubDomainCookies: { enabled: true, domain: `.${rootDomain}` },
          useSecureCookies: true,
        }
      : {},
  })
}

export type Auth = ReturnType<typeof createAuth>

export interface AdminUser {
  id: string
  email: string
  role: "owner" | "admin"
}

export const isAdminRole = (role: unknown): role is AdminUser["role"] =>
  role === "owner" || role === "admin"

type AuthedEnv = {
  Variables: { auth: Auth; adminUser: AdminUser; config: Config }
}

/** Session + role guard for every /v1/admin/* route (except /auth/*). */
export const requireAdmin: MiddlewareHandler<AuthedEnv> = async (c, next) => {
  const auth = c.get("auth")
  const session = await auth.api.getSession({ headers: c.req.raw.headers })
  if (!session) {
    throw new AppError("UNAUTHORIZED", "Sign in to access the admin API")
  }
  const role = (session.user as { role?: unknown }).role
  if (!isAdminRole(role)) {
    throw new AppError("FORBIDDEN", "Your account does not have admin access")
  }
  // TOTP is mandatory in production. /v1/admin/auth/* mounts before this
  // guard, so an unenrolled admin can always reach enrollment — never locked out.
  const twoFactorEnabled = (session.user as { twoFactorEnabled?: boolean }).twoFactorEnabled
  if (c.get("config").isProduction && !twoFactorEnabled) {
    throw new AppError("FORBIDDEN", "Set up two-factor authentication to continue")
  }
  c.set("adminUser", { id: session.user.id, email: session.user.email, role })
  await next()
}
