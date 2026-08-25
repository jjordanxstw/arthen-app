import { describe, expect, it } from "vitest"
import type { ClothParams } from "../src/components/gate/cloth/engine"
import { ClothEngine, PIN_HARD } from "../src/components/gate/cloth/engine"

/** Production-shaped params (mirrors config.ts desktop values). */
const params: ClothParams = {
  gravity: 0.35,
  damping: 0.99,
  iterations: 4,
  tearThreshold: 2.8,
  dragRadius: 40,
  dragForce: 1.0,
  softPinWeight: 0.25,
  maxDisplacement: 80,
}

const build = (cols = 24, rows = 16) => new ClothEngine(cols, rows, 960, 640, params)

describe("cloth engine", () => {
  it("pinned points do not move after 100 update frames", () => {
    const cloth = build()
    const pinnedBefore: [number, number, number][] = []
    for (let i = 0; i < cloth.pointCount; i += 1) {
      if (cloth.pinned[i] === PIN_HARD) {
        pinnedBefore.push([i, cloth.pos[i * 2] as number, cloth.pos[i * 2 + 1] as number])
      }
    }
    expect(pinnedBefore.length).toBe(cloth.cols)

    for (let f = 0; f < 100; f += 1) {
      cloth.drag(480, 320, (f % 2 ? 1 : -1) * 30, 20)
      cloth.step()
    }
    for (const [i, x, y] of pinnedBefore) {
      expect(cloth.pos[i * 2]).toBe(x)
      expect(cloth.pos[i * 2 + 1]).toBe(y)
    }
  })

  it("a constraint stretched past the threshold tears", () => {
    const cloth = build()
    const k = 0
    expect(cloth.alive[k]).toBe(1)
    const b = cloth.pairs[k * 2 + 1] as number
    // Displace one endpoint far past restLength * tearThreshold.
    const stretched =
      (cloth.pos[b * 2] as number) + (cloth.rest[k] as number) * params.tearThreshold * 2
    cloth.pos[b * 2] = stretched
    cloth.prev[b * 2] = stretched
    cloth.step()
    expect(cloth.alive[k]).toBe(0)
  })

  it("a torn constraint is never solved again", () => {
    const cloth = build()
    // Tear every constraint attached to one interior point, then verify no
    // former neighbour holds it: it free-falls under gravity.
    const target = Math.floor(cloth.rows / 2) * cloth.cols + Math.floor(cloth.cols / 2)
    const attached: number[] = []
    for (let k = 0; k < cloth.constraintCount; k += 1) {
      if (cloth.pairs[k * 2] === target || cloth.pairs[k * 2 + 1] === target) {
        attached.push(k)
        cloth.alive[k] = 0
      }
    }
    expect(attached.length).toBe(4)

    const startY = cloth.pos[target * 2 + 1] as number
    let lastY = startY
    for (let f = 0; f < 60; f += 1) {
      cloth.step()
      const y = cloth.pos[target * 2 + 1] as number
      expect(y).toBeGreaterThanOrEqual(lastY) // monotonic fall — nothing pulls back
      lastY = y
    }
    expect(lastY - startY).toBeGreaterThan(100)
    for (const k of attached) expect(cloth.alive[k]).toBe(0)
  })

  it("settles within 500 frames with no input", () => {
    const cloth = build()
    for (let f = 0; f < 500; f += 1) cloth.step()
    expect(cloth.isSettled(0.06)).toBe(true)
    expect(cloth.maxDelta()).toBeLessThan(0.06)
  })

  it("never lets NaN escape under violent randomized input", () => {
    const cloth = build()
    let seed = 42
    const random = () => {
      // Deterministic LCG so a failure is reproducible.
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 0xffffffff
    }
    for (let f = 0; f < 1000; f += 1) {
      cloth.drag(random() * 960, random() * 640, (random() - 0.5) * 1000, (random() - 0.5) * 1000)
      cloth.step()
      if (f % 100 === 0) {
        for (let i = 0; i < cloth.pos.length; i += 1) {
          expect(Number.isFinite(cloth.pos[i])).toBe(true)
        }
      }
    }
    for (let i = 0; i < cloth.pos.length; i += 1) {
      expect(Number.isFinite(cloth.pos[i])).toBe(true)
      expect(Number.isFinite(cloth.prev[i])).toBe(true)
    }
  })
})
