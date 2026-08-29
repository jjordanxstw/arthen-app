import { describe, expect, it } from "vitest"
import { resolveBreakpoint } from "../src/components/gate/bloom/config"
import { SPECIES, seededRandom } from "../src/components/gate/bloom/species"

describe("seeded randomness", () => {
  it("replays the same stream for the same seed", () => {
    const a = seededRandom(1234)
    const b = seededRandom(1234)
    expect([a(), a(), a()]).toEqual([b(), b(), b()])
  })

  it("gives different seeds different streams", () => {
    expect(seededRandom(1)()).not.toBe(seededRandom(2)())
  })

  it("stays inside 0–1", () => {
    const rand = seededRandom(99)
    for (let k = 0; k < 500; k += 1) {
      const value = rand()
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThan(1)
    }
  })
})

describe("species", () => {
  it("grows every flower from the same seed identically", () => {
    for (const species of SPECIES) {
      const first = species(seededRandom(7))
      const second = species(seededRandom(7))
      expect(second.box).toEqual(first.box)
      expect(second.parts.map((p) => p.poly)).toEqual(first.parts.map((p) => p.poly))
    }
  })

  it("returns closed outlines with finite, sane coordinates", () => {
    for (const species of SPECIES) {
      const bloom = species(seededRandom(42))
      expect(bloom.parts.length).toBeGreaterThan(5)
      for (const part of bloom.parts) {
        // Flat x,y pairs, at least a triangle.
        expect(part.poly.length % 2).toBe(0)
        expect(part.poly.length).toBeGreaterThanOrEqual(6)
        expect(part.poly.every(Number.isFinite)).toBe(true)
        expect(part.from).toBeGreaterThanOrEqual(0)
        expect(part.from).toBeLessThanOrEqual(1)
        expect(part.to).toBeGreaterThanOrEqual(0)
        expect(part.to).toBeLessThanOrEqual(1)
      }
    }
  })

  it("reports a box that actually contains every part", () => {
    for (const species of SPECIES) {
      const bloom = species(seededRandom(3))
      const [minX, minY, maxX, maxY] = bloom.box
      expect(maxX).toBeGreaterThan(minX)
      expect(maxY).toBeGreaterThan(minY)
      for (const part of bloom.parts) {
        for (let k = 0; k < part.poly.length; k += 2) {
          expect(part.poly[k]).toBeGreaterThanOrEqual(minX)
          expect(part.poly[k]).toBeLessThanOrEqual(maxX)
          expect(part.poly[k + 1]).toBeGreaterThanOrEqual(minY)
          expect(part.poly[k + 1]).toBeLessThanOrEqual(maxY)
        }
      }
    }
  })

  it("only the daisy (sprig) grows a green stem — the rest are bare heads", () => {
    const [sprig, ...headsOnly] = SPECIES
    const daisy = sprig?.(seededRandom(11))
    // The daisy roots its stem at the art origin, drawn before its bloom.
    expect(daisy?.parts[0]?.anchor).toEqual([0, 0])
    expect(daisy?.parts.some((p) => p.role === "green")).toBe(true)

    for (const species of headsOnly) {
      const bloom = species(seededRandom(11))
      expect(bloom.parts.some((p) => p.role === "green")).toBe(false)
    }
  })

  it("varies between seeds", () => {
    const boxes = [1, 2, 3, 4].map((seed) => SPECIES[0]?.(seededRandom(seed))?.box.join())
    expect(new Set(boxes).size).toBe(4)
  })
})

describe("breakpoints", () => {
  it("lets density override the viewport", () => {
    expect(resolveBreakpoint("low", 1920, 1080)).toBe("mobile")
    expect(resolveBreakpoint("high", 320, 480)).toBe("desktop")
  })

  it("follows the viewport on auto", () => {
    expect(resolveBreakpoint("auto", 390, 844)).toBe("mobile")
    expect(resolveBreakpoint("auto", 800, 1180)).toBe("tablet")
    // An iPad held sideways is a tablet, not a small desktop.
    expect(resolveBreakpoint("auto", 1024, 768)).toBe("tablet")
    expect(resolveBreakpoint("auto", 1440, 900)).toBe("desktop")
    expect(resolveBreakpoint("auto", 2560, 1440)).toBe("desktop")
  })

  it("treats a short viewport as small, however wide it is", () => {
    // A phone held sideways is 844x390 — a tablet pitch would plant three
    // enormous flowers behind the panel.
    expect(resolveBreakpoint("auto", 844, 390)).toBe("mobile")
    expect(resolveBreakpoint("auto", 1180, 500)).toBe("tablet")
  })
})
