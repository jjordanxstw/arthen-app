import { schema } from "@arthen/db"
import { eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import {
  createOwner,
  dbAvailable,
  PROD_BINDINGS,
  setupTestApi,
  signIn,
  type TestApi,
} from "./helpers"

const available = await dbAvailable()

/**
 * The gate only fires in production, so neither local dev nor the other suites
 * ever reach it. Getting it wrong in either direction is expensive: too strict
 * locks every admin out of the live site, too loose leaves 2FA optional.
 */
describe.runIf(available)("two-factor gate (production config)", () => {
  let api: TestApi
  let cookie: string

  beforeAll(async () => {
    api = await setupTestApi(PROD_BINDINGS)
    const owner = await createOwner(api.db, "prod-owner@test.local")
    cookie = await signIn(api, owner.email, owner.password)
  })
  afterAll(async () => {
    await api.close()
  })

  it("refuses admin data routes until the account enrols", async () => {
    const res = await api.request("/v1/admin/stats", {
      headers: { cookie, origin: "http://localhost:5173" },
    })
    expect(res.status).toBe(403)
    const body = (await res.json()) as { error: { code: string; message: string } }
    expect(body.error.code).toBe("FORBIDDEN")
    expect(body.error.message).toMatch(/two-factor/i)
  })

  it("still lets that account reach enrolment, so nobody is locked out", async () => {
    const res = await api.request("/v1/admin/auth/two-factor/enable", {
      method: "POST",
      headers: { "Content-Type": "application/json", origin: "http://localhost:5173", cookie },
      body: JSON.stringify({ password: "test-password-123" }),
    })
    expect(res.status).toBe(200)
  })

  it("opens the admin routes once the account is enrolled", async () => {
    await api.db
      .update(schema.user)
      .set({ twoFactorEnabled: true })
      .where(eq(schema.user.email, "prod-owner@test.local"))
    const res = await api.request("/v1/admin/stats", {
      headers: { cookie, origin: "http://localhost:5173" },
    })
    expect(res.status).toBe(200)
  })
})
