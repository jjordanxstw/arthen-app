import { describe, expect, it } from "vitest"
import { chance, hash, hash2, hash3, pick, range } from "@/components/gate/pixel/rng"

// Every raindrop, lit window and cell of static is a hash of its own index.
// If the hash is not stable, a frozen `?t=` render is not reproducible; if it
// is not well mixed, the rain falls in visible rows.

describe("hash", () => {
  it("is in [0, 1) and stable", () => {
    for (let i = -50; i < 500; i++) {
      const value = hash(i)
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThan(1)
      expect(hash(i)).toBe(value)
    }
  })

  it("spreads neighbouring indices apart", () => {
    let close = 0
    for (let i = 0; i < 500; i++) {
      if (Math.abs(hash(i) - hash(i + 1)) < 0.02) close += 1
    }
    // Independent draws would collide this closely about 4% of the time.
    expect(close).toBeLessThan(40)
  })

  it("fills the range evenly", () => {
    const buckets = new Array(10).fill(0)
    for (let i = 0; i < 4000; i++) {
      const bucket = Math.min(9, Math.floor(hash(i) * 10))
      buckets[bucket] = (buckets[bucket] ?? 0) + 1
    }
    for (const count of buckets) {
      expect(count).toBeGreaterThan(280)
      expect(count).toBeLessThan(520)
    }
  })
})

describe("hash2 and hash3", () => {
  it("are independent in each argument", () => {
    // Varying only the second argument must not track the first.
    for (const a of [0, 7, 1000]) {
      const values = Array.from({ length: 40 }, (_, b) => hash2(a, b))
      const mean = values.reduce((sum, v) => sum + v, 0) / values.length
      expect(mean).toBeGreaterThan(0.3)
      expect(mean).toBeLessThan(0.7)
      expect(new Set(values).size).toBe(values.length)
    }
    expect(hash2(3, 5)).not.toBeCloseTo(hash2(5, 3), 3)
    expect(hash3(1, 2, 3)).not.toBeCloseTo(hash3(3, 2, 1), 3)
  })

  it("is stable across calls", () => {
    expect(hash2(12, 34)).toBe(hash2(12, 34))
    expect(hash3(1, 2, 3)).toBe(hash3(1, 2, 3))
  })
})

describe("helpers", () => {
  it("range stays inside its bounds", () => {
    for (let i = 0; i < 200; i++) {
      const value = range(i, 4, -2.5, 7.5)
      expect(value).toBeGreaterThanOrEqual(-2.5)
      expect(value).toBeLessThan(7.5)
    }
  })

  it("chance fires about as often as asked", () => {
    let hits = 0
    for (let i = 0; i < 2000; i++) if (chance(i, 9, 0.25)) hits += 1
    expect(hits).toBeGreaterThan(400)
    expect(hits).toBeLessThan(600)
  })

  it("pick returns an element, always", () => {
    const items = ["a", "b", "c"] as const
    const seen = new Set<string>()
    for (let i = 0; i < 60; i++) seen.add(pick(items, i, 1))
    expect(seen.size).toBe(3)
    expect(() => pick([], 0, 0)).toThrow()
  })
})
