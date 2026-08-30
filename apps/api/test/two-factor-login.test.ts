import { schema } from "@arthen/db"
import { base32 } from "@better-auth/utils/base32"
import { createOTP } from "@better-auth/utils/otp"
import { eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { createOwner, dbAvailable, setupTestApi, signIn, type TestApi } from "./helpers"

const available = await dbAvailable()

const ORIGIN = "http://localhost:5173"
const json = (cookie: string, body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json", origin: ORIGIN, cookie },
  body: JSON.stringify(body),
})
const cookiesOf = (res: Response) =>
  (res.headers.getSetCookie?.() ?? [res.headers.get("set-cookie") ?? ""])
    .map((c) => c.split(";")[0])
    .filter(Boolean)
    .join("; ")

/**
 * The whole login as a customer of the admin SPA experiences it: enrol,
 * sign out, sign in again and get held at the second factor, clear it with
 * a live TOTP code, then with a backup code. Every step goes through the
 * real plugin endpoints — nothing is set on the user row by hand.
 */
describe.runIf(available)("two-factor login flow", () => {
  let api: TestApi
  const email = "totp@test.local"
  const password = "test-password-123"
  let secret = ""
  let backupCodes: string[] = []

  beforeAll(async () => {
    api = await setupTestApi()
    await createOwner(api.db, email, password)
  })
  afterAll(async () => {
    await api.close()
  })

  it("enrols: enable returns a TOTP URI, verify-totp turns the flag on", async () => {
    const cookie = await signIn(api, email, password)

    const enable = await api.request("/v1/admin/auth/two-factor/enable", json(cookie, { password }))
    expect(enable.status).toBe(200)
    const enabled = (await enable.json()) as { totpURI: string; backupCodes: string[] }
    // The URI carries the secret base32-encoded for authenticator apps; the
    // OTP generator wants the raw string the server signs with.
    const encoded = new URL(enabled.totpURI).searchParams.get("secret") ?? ""
    secret = new TextDecoder().decode(base32.decode(encoded))
    backupCodes = enabled.backupCodes
    expect(secret).not.toBe("")
    expect(backupCodes.length).toBeGreaterThan(0)

    // Enable alone must not switch the account over — a lost phone mid-setup
    // would otherwise lock the admin out before they ever scanned the QR.
    const before = await api.db.select().from(schema.user).where(eq(schema.user.email, email))
    expect(before[0]?.twoFactorEnabled).toBe(false)

    const code = await createOTP(secret).totp()
    const verify = await api.request(
      "/v1/admin/auth/two-factor/verify-totp",
      json(cookie, { code }),
    )
    expect(verify.status).toBe(200)
    const after = await api.db.select().from(schema.user).where(eq(schema.user.email, email))
    expect(after[0]?.twoFactorEnabled).toBe(true)
  })

  it("password alone answers twoFactorRedirect and grants no session", async () => {
    const res = await api.request("/v1/admin/auth/sign-in/email", json("", { email, password }))
    expect(res.status).toBe(200)
    const body = (await res.json()) as { twoFactorRedirect?: boolean; twoFactorMethods?: string[] }
    expect(body.twoFactorRedirect).toBe(true)
    expect(body.twoFactorMethods).toContain("totp")

    // Whatever cookies came back, none of them is a working session.
    const probe = await api.request("/v1/admin/stats", { headers: { cookie: cookiesOf(res) } })
    expect(probe.status).toBe(401)
  })

  it("a live TOTP code completes the sign-in", async () => {
    const first = await api.request("/v1/admin/auth/sign-in/email", json("", { email, password }))
    const pending = cookiesOf(first)
    const code = await createOTP(secret).totp()
    const verify = await api.request(
      "/v1/admin/auth/two-factor/verify-totp",
      json(pending, { code }),
    )
    expect(verify.status).toBe(200)
    const session = cookiesOf(verify)
    const stats = await api.request("/v1/admin/stats", { headers: { cookie: session } })
    expect(stats.status).toBe(200)
  })

  it("a wrong TOTP code is refused and audited", async () => {
    const first = await api.request("/v1/admin/auth/sign-in/email", json("", { email, password }))
    const verify = await api.request(
      "/v1/admin/auth/two-factor/verify-totp",
      json(cookiesOf(first), { code: "000000" }),
    )
    expect(verify.status).toBeGreaterThanOrEqual(400)

    const rows = await api.db
      .select()
      .from(schema.adminActions)
      .where(eq(schema.adminActions.action, "auth.sign_in_failed"))
    expect(rows.some((r) => r.entityId === "/two-factor/verify-totp")).toBe(true)
  })

  it("a backup code works once", async () => {
    const backup = backupCodes[0] as string
    const first = await api.request("/v1/admin/auth/sign-in/email", json("", { email, password }))
    const verify = await api.request(
      "/v1/admin/auth/two-factor/verify-backup-code",
      json(cookiesOf(first), { code: backup }),
    )
    expect(verify.status).toBe(200)
    const stats = await api.request("/v1/admin/stats", { headers: { cookie: cookiesOf(verify) } })
    expect(stats.status).toBe(200)

    const again = await api.request("/v1/admin/auth/sign-in/email", json("", { email, password }))
    const reuse = await api.request(
      "/v1/admin/auth/two-factor/verify-backup-code",
      json(cookiesOf(again), { code: backup }),
    )
    expect(reuse.status).toBeGreaterThanOrEqual(400)
  })

  it("audits one sign-in per completed login, not one per password check", async () => {
    const rows = await api.db
      .select()
      .from(schema.adminActions)
      .where(eq(schema.adminActions.action, "auth.sign_in"))
    // Enrolment sign-in (no 2FA yet) + TOTP login + backup-code login.
    const mine = rows.filter((r) => r.actorEmail === email)
    expect(mine).toHaveLength(3)
  })
})
