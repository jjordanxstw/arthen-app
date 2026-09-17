import { AppError } from "@arthen/core"
import { type Db, schema, writeAudit } from "@arthen/db"
import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { APIError, createAuthMiddleware } from "better-auth/api"
import { twoFactor } from "better-auth/plugins"
import type { MiddlewareHandler } from "hono"
import type { Config } from "./env"

/** Endpoints whose outcome is a sign-in decision: the password step and the second factor. */
const SIGN_IN_PATHS = new Set([
  "/sign-in/email",
  "/two-factor/verify-totp",
  "/two-factor/verify-backup-code",
])

const isTwoFactorUser = (user: unknown): boolean =>
  (user as { twoFactorEnabled?: boolean } | undefined)?.twoFactorEnabled === true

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
      // Sign-in outcomes, success and failure, at both steps. The mutation
      // audit trail never sees these, and a guessing burst — password or
      // TOTP — is what this row makes visible.
      after: createAuthMiddleware(async (ctx) => {
        if (!SIGN_IN_PATHS.has(ctx.path)) return
        const failed = ctx.context.returned instanceof APIError
        const session = ctx.context.newSession
        // Password accepted but the second factor is still owed. This hook
        // runs before the plugin's, which is about to void that session —
        // the real sign-in is the verify-totp / backup-code call.
        if (!failed && ctx.path === "/sign-in/email" && isTwoFactorUser(session?.user)) return
        if (!failed && !session) return
        // Verification also runs during enrolment, from a live session. A
        // sign-in is the one that arrives on the plugin's pending-2FA cookie.
        if (!failed && ctx.path !== "/sign-in/email") {
          const pending = ctx.getCookie(ctx.context.createAuthCookie("two_factor").name)
          if (!pending) return
        }
        const ip = ctx.request?.headers.get("cf-connecting-ip") ?? undefined
        try {
          await writeAudit(
            db,
            failed || !session
              ? {
                  actorId: null,
                  actorEmail: String((ctx.body as { email?: unknown })?.email ?? ""),
                  action: "auth.sign_in_failed",
                  entityType: "session",
                  entityId: ctx.path,
                  ip,
                }
              : {
                  actorId: session.user.id,
                  actorEmail: session.user.email,
                  action: "auth.sign_in",
                  entityType: "session",
                  entityId: session.session.id,
                  ip,
                },
          )
        } catch (error) {
          console.warn("auth audit failed", error)
        }
      }),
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

/**
 * Owner-only. Staff management is the one place the two roles differ: an admin
 * can run the shop, only an owner can decide who else can. Mount after
 * `requireAdmin`, which has already put `adminUser` on the context.
 */
export const requireOwner: MiddlewareHandler<AuthedEnv> = async (c, next) => {
  if (c.get("adminUser").role !== "owner") {
    throw new AppError("FORBIDDEN", "Only an owner can manage staff")
  }
  await next()
}
