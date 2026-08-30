import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { checkoutBody, dbAvailable, seedCatalog, setupTestApi, type TestApi } from "./helpers"

const available = await dbAvailable()

describe.runIf(available)("GET /v1/orders/lookup", () => {
  let api: TestApi
  let orderNumber: string
  let payToken: string

  beforeAll(async () => {
    api = await setupTestApi()
    const { variantId } = await seedCatalog(api.db, { quota: 5 })
    const res = await api.request("/v1/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json", "cf-connecting-ip": "10.0.0.1" },
      body: JSON.stringify({
        ...checkoutBody(variantId, 1),
        email: "lookup@example.com",
        phone: "0812345678",
      }),
    })
    expect(res.status).toBe(201)
    const created = (await res.json()) as { orderNumber: string; payToken: string }
    orderNumber = created.orderNumber
    payToken = created.payToken
  })
  afterAll(async () => {
    await api.close()
  })

  const lookup = (number: string, email: string) =>
    api.request(
      `/v1/orders/lookup?number=${encodeURIComponent(number)}&email=${encodeURIComponent(email)}`,
    )

  it("returns a privacy-reduced address, never the street or full phone", async () => {
    const res = await lookup(orderNumber, "lookup@example.com")
    expect(res.status).toBe(200)
    const body = (await res.json()) as {
      shippingAddress: Record<string, string>
    }
    expect(body.shippingAddress).toEqual({
      recipient: "Test Customer",
      district: "Khlong Toei",
      province: "Bangkok",
      postalCode: "10110",
      phoneMasked: "08x-xxx-5678",
    })
    // The guessable-number threat model: no street address, no raw phone.
    expect(body.shippingAddress.line1).toBeUndefined()
    expect(body.shippingAddress.phone).toBeUndefined()
  })

  it("answers a wrong email with a generic 404", async () => {
    const res = await lookup(orderNumber, "wrong@example.com")
    expect(res.status).toBe(404)
  })

  it("carries security headers on error responses too", async () => {
    const res = await lookup(orderNumber, "wrong@example.com")
    expect(res.status).toBe(404)
    expect(res.headers.get("Strict-Transport-Security")).toContain("max-age=")
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff")
  })

  it("rejects a proof key outside this order's own prefix", async () => {
    const foreign = await api.request(`/v1/checkout/${orderNumber}/proof`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "cf-connecting-ip": "10.0.0.2" },
      body: JSON.stringify({ key: "proofs/PO-000000-9999/slip.png", token: payToken }),
    })
    expect(foreign.status).toBe(400)
    const body = (await foreign.json()) as { error: { code: string } }
    expect(body.error.code).toBe("VALIDATION_ERROR")

    const media = await api.request(`/v1/checkout/${orderNumber}/proof`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "cf-connecting-ip": "10.0.0.2" },
      body: JSON.stringify({ key: "media/2026/08/x.png", token: payToken }),
    })
    expect(media.status).toBe(400)
  })

  it("rejects a proof submit whose upload never happened", async () => {
    const res = await api.request(`/v1/checkout/${orderNumber}/proof`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "cf-connecting-ip": "10.0.0.3" },
      body: JSON.stringify({ key: `proofs/${orderNumber}/0-ghost.png`, token: payToken }),
    })
    expect(res.status).toBe(400)
  })

  it("rejects a wrong content-type upload and deletes the object", async () => {
    const key = `proofs/${orderNumber}/2-nasty.html`
    await api.bindings.R2_PRIVATE.put(key, new ArrayBuffer(64), {
      httpMetadata: { contentType: "text/html" },
    })
    const res = await api.request(`/v1/checkout/${orderNumber}/proof`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "cf-connecting-ip": "10.0.0.4" },
      body: JSON.stringify({ key, token: payToken }),
    })
    expect(res.status).toBe(400)
    expect(await api.bindings.R2_PRIVATE.head(key)).toBeNull()
  })

  it("accepts a verified upload under the order's own prefix", async () => {
    const key = `proofs/${orderNumber}/1-slip.png`
    await api.bindings.R2_PRIVATE.put(key, new ArrayBuffer(128), {
      httpMetadata: { contentType: "image/png" },
    })
    const res = await api.request(`/v1/checkout/${orderNumber}/proof`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "cf-connecting-ip": "10.0.0.5" },
      body: JSON.stringify({ key, token: payToken }),
    })
    expect(res.status).toBe(201)
  })

  it("rate limits number-walking per email, even across IPs", async () => {
    // The storefront fetches this server-side, so the IP is shared by every
    // customer — the window must follow the email being probed instead.
    let last: Response | null = null
    for (let i = 0; i < 21; i++) {
      last = await api.request(
        `/v1/orders/lookup?number=PO-260830-${String(1000 + i)}&email=walk@example.com`,
        { headers: { "cf-connecting-ip": `10.9.${i}.1` } },
      )
    }
    expect(last?.status).toBe(429)

    // Another customer from one of those same IPs is unaffected.
    const other = await lookup(orderNumber, "lookup@example.com")
    expect(other.status).toBe(200)
  })
})
