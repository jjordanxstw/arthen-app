import { describe, expect, it } from "vitest"
import {
  LOOP_MS,
  LOOP_SECONDS,
  makePath,
  type PathKey,
  phaseAt,
  pulse,
  scheduled,
  smooth,
  wave,
  wrap,
} from "@/components/gate/pixel/loop"

// The whole gate is one 28-second loop that has to close on itself exactly.
// If the spline or any of these signals fails to, the seam shows once a loop,
// forever — and it is the one fault a still frame cannot reveal.

function at<T>(list: readonly T[], index: number): T {
  const item = list[index]
  if (item === undefined) throw new Error(`no element ${index}`)
  return item
}

const KEYS: readonly PathKey[] = [
  { t: 0, values: [1, 10, -3] },
  { t: 6, values: [2, 8, -3.5] },
  { t: 13, values: [1.4, 11, -2.6] },
  { t: 20, values: [0.6, 9, -3.2] },
]

describe("the clock", () => {
  it("wraps any second into the loop", () => {
    expect(wrap(0)).toBe(0)
    expect(wrap(LOOP_SECONDS)).toBe(0)
    expect(wrap(LOOP_SECONDS + 3)).toBeCloseTo(3, 9)
    expect(wrap(-1)).toBeCloseTo(LOOP_SECONDS - 1, 9)
    for (let i = -100; i < 200; i++) {
      const t = wrap(i * 1.37)
      expect(t).toBeGreaterThanOrEqual(0)
      expect(t).toBeLessThan(LOOP_SECONDS)
    }
  })

  it("phaseAt wraps into [0, 1) and honours the offset", () => {
    expect(phaseAt(0, 0)).toBe(0)
    expect(phaseAt(LOOP_MS, 0)).toBe(0)
    expect(phaseAt(LOOP_MS / 2, 0)).toBeCloseTo(0.5, 12)
    expect(phaseAt(1000, LOOP_MS - 1000)).toBeCloseTo(0, 12)
    expect(phaseAt(-1000, 0)).toBeCloseTo(1 - 1000 / LOOP_MS, 12)
    for (let i = 0; i < 50; i++) {
      const phase = phaseAt(i * 1234.5, 777)
      expect(phase).toBeGreaterThanOrEqual(0)
      expect(phase).toBeLessThan(1)
    }
  })
})

describe("the signals", () => {
  it("wave repeats on its period and stays in range", () => {
    for (const period of [4, 7, 14]) {
      for (let i = 0; i < 40; i++) {
        const t = i * 0.83
        expect(wave(t, period)).toBeCloseTo(wave(t + period, period), 9)
        expect(Math.abs(wave(t, period))).toBeLessThanOrEqual(1)
      }
    }
  })

  it("smooth is clamped and eases at both ends", () => {
    expect(smooth(-1)).toBe(0)
    expect(smooth(0)).toBe(0)
    expect(smooth(0.5)).toBeCloseTo(0.5, 9)
    expect(smooth(1)).toBe(1)
    expect(smooth(2)).toBe(1)
    // Flat at the ends, steepest in the middle.
    expect(smooth(0.05)).toBeLessThan(0.05)
    expect(smooth(0.95)).toBeGreaterThan(0.95)
  })

  it("pulse rises, holds and falls once, on both sides of the seam", () => {
    expect(pulse(5, 5, 0.2, 0.1, 0.3)).toBe(0)
    expect(pulse(5.2, 5, 0.2, 0.1, 0.3)).toBeCloseTo(1, 6)
    expect(pulse(5.29, 5, 0.2, 0.1, 0.3)).toBe(1)
    expect(pulse(5.61, 5, 0.2, 0.1, 0.3)).toBe(0)
    // An event that starts at 27.9 is still finishing at 0.1.
    expect(pulse(0.1, 27.9, 0.2, 0.1, 0.3)).toBeGreaterThan(0.5)
  })

  it("scheduled takes the strongest of its pulses", () => {
    const times = [3, 12]
    for (const at of times) expect(scheduled(at + 0.3, times, 0.2, 0.2, 0.4)).toBe(1)
    expect(scheduled(7, times, 0.2, 0.2, 0.4)).toBe(0)
    for (let i = 0; i < 280; i++) {
      const v = scheduled(i / 10, times, 0.2, 0.2, 0.4)
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThanOrEqual(1)
    }
  })
})

describe("makePath", () => {
  const path = makePath(KEYS)

  it("closes on itself", () => {
    const start = path(0)
    for (const seconds of [LOOP_SECONDS, 2 * LOOP_SECONDS, -LOOP_SECONDS]) {
      const again = path(seconds)
      for (let d = 0; d < start.length; d++) expect(at(again, d)).toBeCloseTo(at(start, d), 9)
    }
  })

  it("passes through every key as written", () => {
    for (const key of KEYS) {
      const here = path(key.t)
      for (let d = 0; d < key.values.length; d++) {
        expect(at(here, d)).toBeCloseTo(at(key.values, d), 9)
      }
    }
  })

  it("is C1 across the seam and at every key", () => {
    const h = 1e-4
    for (const t of [...KEYS.map((k) => k.t), LOOP_SECONDS]) {
      const before = path(t - h)
      const here = path(t)
      const after = path(t + h)
      for (let d = 0; d < here.length; d++) {
        const left = (at(here, d) - at(before, d)) / h
        const right = (at(after, d) - at(here, d)) / h
        expect(Math.abs(left - right)).toBeLessThan(0.02)
      }
    }
  })

  it("never overshoots the keys either side of it", () => {
    for (let d = 0; d < 3; d++) {
      const lo = Math.min(...KEYS.map((k) => at(k.values, d)))
      const hi = Math.max(...KEYS.map((k) => at(k.values, d)))
      const slack = (hi - lo) * 0.2
      for (let i = 0; i < 1000; i++) {
        const v = at(path((i / 1000) * LOOP_SECONDS), d)
        expect(v).toBeGreaterThanOrEqual(lo - slack)
        expect(v).toBeLessThanOrEqual(hi + slack)
      }
    }
  })

  it("refuses a path it cannot interpolate", () => {
    expect(() => makePath([])).toThrow()
    expect(() => makePath([{ t: 0, values: [1] }])).toThrow()
  })
})
