import { describe, expect, it } from "vitest"
import { AppError } from "../src/errors"
import {
  assertTransition,
  canTransition,
  nextStatuses,
  ORDER_STATUSES,
  type OrderStatus,
} from "../src/order/state"

// Independent copy of the spec §4 diagram — deliberately NOT derived from the
// implementation, so a bug in the transition map fails here.
const ALLOWED: ReadonlySet<string> = new Set(
  (
    [
      ["draft", "pending_payment"],
      ["pending_payment", "payment_submitted"],
      ["pending_payment", "expired"],
      ["pending_payment", "cancelled"],
      ["payment_submitted", "confirmed"],
      ["payment_submitted", "pending_payment"],
      ["confirmed", "in_production"],
      ["confirmed", "packing"],
      ["confirmed", "refunded"],
      ["confirmed", "cancelled"],
      ["in_production", "packing"],
      ["in_production", "refunded"],
      ["packing", "shipped"],
      ["shipped", "delivered"],
    ] as const
  ).map(([from, to]) => `${from}→${to}`),
)

describe("order state machine", () => {
  it("allows every valid transition and rejects every invalid one (full matrix)", () => {
    for (const from of ORDER_STATUSES) {
      for (const to of ORDER_STATUSES) {
        const expected = ALLOWED.has(`${from}→${to}`)
        expect(canTransition(from, to), `${from} → ${to}`).toBe(expected)
      }
    }
  })

  it("assertTransition throws AppError(INVALID_TRANSITION) on invalid moves", () => {
    expect(() => assertTransition("draft", "shipped")).toThrowError(AppError)
    try {
      assertTransition("delivered", "draft")
      expect.unreachable("should have thrown")
    } catch (e) {
      expect(e).toBeInstanceOf(AppError)
      expect((e as AppError).code).toBe("INVALID_TRANSITION")
    }
    expect(() => assertTransition("confirmed", "in_production")).not.toThrow()
  })

  it("blocks in_production for stocked orders but allows it for preorder", () => {
    expect(canTransition("confirmed", "in_production", "stocked")).toBe(false)
    expect(canTransition("confirmed", "in_production", "preorder")).toBe(true)
    expect(canTransition("confirmed", "packing", "stocked")).toBe(true)
    expect(() => assertTransition("confirmed", "in_production", "stocked")).toThrowError(AppError)
  })

  it("terminal states have no exits", () => {
    for (const terminal of ["delivered", "expired", "cancelled", "refunded"] as OrderStatus[]) {
      expect(nextStatuses(terminal)).toEqual([])
    }
  })

  it("nextStatuses respects selling mode", () => {
    expect(nextStatuses("confirmed", "stocked")).not.toContain("in_production")
    expect(nextStatuses("confirmed", "preorder")).toContain("in_production")
  })
})
