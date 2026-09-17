import { describe, expect, it } from "vitest"
import { type GateInput, shouldGate } from "@/lib/holding-shared"

const OPEN = { active: false, allowOrders: false }
const SHUT = { active: true, allowOrders: false }
const SHUT_BUT_PAYABLE = { active: true, allowOrders: true }

const gate = (pathname: string, holding: GateInput["holding"], hasPreviewCookie = false) =>
  shouldGate({ pathname, holding, hasPreviewCookie })

describe("shouldGate", () => {
  it("serves the shop when maintenance is off", () => {
    for (const path of ["/", "/lookbook", "/products/varuna-pants", "/checkout"]) {
      expect(gate(path, OPEN)).toBe(false)
    }
  })

  it("shuts every page when maintenance is on", () => {
    for (const path of [
      "/",
      "/lookbook",
      "/products/varuna-pants",
      "/collections/all",
      "/search",
      "/cart",
      "/checkout",
      "/pages/about",
      "/anything/at/all",
    ]) {
      expect(gate(path, SHUT)).toBe(true)
    }
  })

  it("never shuts the holding page or its form — that would be a loop", () => {
    expect(gate("/holding", SHUT)).toBe(false)
    expect(gate("/api/holding", SHUT)).toBe(false)
  })

  it("keeps robots.txt and .well-known reachable while shut", () => {
    expect(gate("/robots.txt", SHUT)).toBe(false)
    expect(gate("/.well-known/security.txt", SHUT)).toBe(false)
  })

  it("serves static files so the holding page is not missing its own logo", () => {
    for (const path of [
      "/logos/arthen-mark.png",
      "/icon.svg",
      "/fonts/win95fa-latin-400-normal.woff2",
      "/textures/grain-plate-128.png",
      "/_next/static/chunk.js",
    ]) {
      expect(gate(path, SHUT)).toBe(false)
    }
  })

  it("shuts /sitemap.xml — generating it would query the catalogue", () => {
    expect(gate("/sitemap.xml", SHUT)).toBe(true)
  })

  it("opens order and payment pages only when the owner allows it", () => {
    expect(gate("/order", SHUT)).toBe(true)
    expect(gate("/pay/PO-260917-0001", SHUT)).toBe(true)

    expect(gate("/order", SHUT_BUT_PAYABLE)).toBe(false)
    expect(gate("/order/PO-260917-0001", SHUT_BUT_PAYABLE)).toBe(false)
    expect(gate("/pay/PO-260917-0001", SHUT_BUT_PAYABLE)).toBe(false)
    // Everything else stays shut.
    expect(gate("/", SHUT_BUT_PAYABLE)).toBe(true)
    expect(gate("/lookbook", SHUT_BUT_PAYABLE)).toBe(true)
  })

  it("does not open a route that merely starts with an allowed name", () => {
    expect(gate("/ordering-guide", SHUT_BUT_PAYABLE)).toBe(true)
    expect(gate("/holdings", SHUT)).toBe(true)
  })

  it("lets the preview cookie through everywhere", () => {
    expect(gate("/", SHUT, true)).toBe(false)
    expect(gate("/products/varuna-pants", SHUT, true)).toBe(false)
  })

  it("fails open when KV could not be read", () => {
    // Better to briefly serve a site meant to be hidden than to take the whole
    // shop down because a cache was unreachable.
    expect(gate("/", null)).toBe(false)
    expect(gate("/checkout", null)).toBe(false)
  })

  it("treats the review link like the order pages", () => {
    expect(gate("/review/PO-260917-0001", SHUT)).toBe(true)
    expect(gate("/review/PO-260917-0001", SHUT_BUT_PAYABLE)).toBe(false)
  })
})
