import { schema } from "@arthen/db"
import { eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { isAdminRole } from "../src/auth"
import { createOwner, dbAvailable, setupTestApi, signIn, type TestApi } from "./helpers"

const available = await dbAvailable()

describe("role guard", () => {
  it("accepts only owner/admin roles — anything else is FORBIDDEN material", () => {
    expect(isAdminRole("owner")).toBe(true)
    expect(isAdminRole("admin")).toBe(true)
    expect(isAdminRole("customer")).toBe(false)
    expect(isAdminRole(undefined)).toBe(false)
    expect(isAdminRole(null)).toBe(false)
    expect(isAdminRole("")).toBe(false)
  })
})

describe.runIf(available)("admin route protection", () => {
  let api: TestApi

  beforeAll(async () => {
    api = await setupTestApi()
  })
  afterAll(async () => {
    await api.close()
  })

  it("rejects unauthenticated requests with 401 UNAUTHORIZED", async () => {
    const res = await api.request("/v1/admin/stats")
    expect(res.status).toBe(401)
    const body = (await res.json()) as { error: { code: string } }
    expect(body.error.code).toBe("UNAUTHORIZED")
  })

  it("rejects garbage session cookies", async () => {
    const res = await api.request("/v1/admin/orders", {
      headers: { cookie: "better-auth.session_token=not-a-real-token" },
    })
    expect(res.status).toBe(401)
  })

  it("self-signup is disabled", async () => {
    const res = await api.request("/v1/admin/auth/sign-up/email", {
      method: "POST",
      headers: { "Content-Type": "application/json", origin: "http://localhost:5173" },
      body: JSON.stringify({
        email: "intruder@example.com",
        password: "password-123456",
        name: "Intruder",
      }),
    })
    expect(res.status).toBeGreaterThanOrEqual(400)
  })

  it("lets a signed-in owner through and rejects wrong passwords", async () => {
    const { email, password } = await createOwner(api.db)

    const bad = await api.request("/v1/admin/auth/sign-in/email", {
      method: "POST",
      headers: { "Content-Type": "application/json", origin: "http://localhost:5173" },
      body: JSON.stringify({ email, password: "wrong-password-1" }),
    })
    expect(bad.status).toBeGreaterThanOrEqual(400)

    const cookie = await signIn(api, email, password)
    const res = await api.request("/v1/admin/stats", { headers: { cookie } })
    expect(res.status).toBe(200)
    const body = (await res.json()) as { proofsPending: number }
    expect(typeof body.proofsPending).toBe("number")
  })

  it("audits both successful and failed sign-ins", async () => {
    const { email, password } = await createOwner(api.db, "audited@test.local")
    await api.request("/v1/admin/auth/sign-in/email", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        origin: "http://localhost:5173",
        "cf-connecting-ip": "5.5.5.5",
      },
      body: JSON.stringify({ email, password: "definitely-wrong" }),
    })
    await signIn(api, email, password)

    const rows = await api.db
      .select()
      .from(schema.adminActions)
      .where(eq(schema.adminActions.entityType, "session"))
    const actions = rows.map((row) => row.action)
    expect(actions).toContain("auth.sign_in")
    // The failed attempt is attributed by the email that was tried.
    expect(
      rows.some((row) => row.action === "auth.sign_in_failed" && row.actorEmail === email),
    ).toBe(true)
  })

  it("two-factor enrolment is reachable while data routes are gated", async () => {
    // The gate itself only fires in production; the auth route must stay
    // mounted ahead of requireAdmin either way, or enrolment is impossible.
    const { email, password } = await createOwner(api.db, "enrol@test.local")
    const cookie = await signIn(api, email, password)
    const res = await api.request("/v1/admin/auth/two-factor/enable", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        origin: "http://localhost:5173",
        cookie,
      },
      body: JSON.stringify({ password }),
    })
    expect(res.status).toBe(200)
    const body = (await res.json()) as { totpURI?: string; backupCodes?: string[] }
    expect(body.totpURI).toContain("otpauth://totp/")
    expect(body.backupCodes?.length).toBeGreaterThan(0)
  })
})
