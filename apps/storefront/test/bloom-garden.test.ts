import { describe, expect, it } from "vitest"
import { BLOOM_INKS, BLOOM_ROLE_INKS, bloomConfig } from "../src/components/gate/bloom/config"
import { type KeepOut, type Plot, planGarden, plotGrid } from "../src/components/gate/bloom/garden"

const { min, max } = bloomConfig.bloomCount
const pool = Math.round(max * bloomConfig.plotPool)

/** Viewports the garden actually ships to, with the breakpoint each resolves to. */
const SCREENS = [
  [1440, 900, "desktop"],
  [2560, 1440, "desktop"],
  [768, 1024, "tablet"],
  [1024, 768, "tablet"],
  [390, 844, "mobile"],
  [844, 390, "mobile"],
  [360, 640, "mobile"],
] as const

describe("plot grid", () => {
  it("lands near the requested plot size on a normal viewport", () => {
    // A wide count range, so this measures the pitch maths and nothing else.
    expect(plotGrid(1440, 900, 300, 4, 40)).toEqual([5, 3])
    expect(plotGrid(1440, 900, 180, 4, 40)).toEqual([8, 5])
  })

  it("always lands inside the count range, on any shape of screen", () => {
    for (const [w, h] of [
      [3840, 2160],
      [5120, 1440],
      [1440, 900],
      [390, 844],
      [320, 480],
    ] as const) {
      const [cols, rows] = plotGrid(w, h, 240, max, pool)
      expect(cols * rows).toBeGreaterThanOrEqual(max)
      expect(cols * rows).toBeLessThanOrEqual(pool)
    }
  })

  it("prefers square cells to the asking pitch", () => {
    // 900x900 at a 300px pitch is exactly 3x3, and staying square is worth
    // more than the two cells a 4x3 would add.
    expect(plotGrid(900, 900, 300, 9, 12)).toEqual([3, 3])
  })
})

describe("garden layout", () => {
  const plan = (w = 1440, h = 900, seed?: number) =>
    planGarden(w, h, "desktop", bloomConfig, 3, seed)
  const gap = (a: Plot, b: Plot) => Math.hypot(a.x - b.x, a.y - b.y)

  it("plants the same handful of flowers on every screen there is", () => {
    for (const [w, h, bp] of SCREENS) {
      for (let seed = 1; seed <= 10; seed += 1) {
        const plots = planGarden(w, h, bp, bloomConfig, 3, seed)
        expect(plots.length).toBeGreaterThanOrEqual(min)
        expect(plots.length).toBeLessThanOrEqual(max)
      }
    }
  })

  it("keeps every flower on the screen and standing at an angle", () => {
    for (const plot of plan()) {
      expect(plot.x).toBeGreaterThan(0)
      expect(plot.x).toBeLessThan(1440)
      expect(plot.y).toBeGreaterThan(0)
      expect(plot.y).toBeLessThan(900)
      expect(plot.size).toBeGreaterThan(0)
      expect(Math.abs(plot.tilt)).toBeLessThanOrEqual(bloomConfig.tilt)
    }
  })

  it("replays exactly for the same seed and viewport", () => {
    expect(plan(1440, 900, 5)).toEqual(plan(1440, 900, 5))
  })

  it("deals species evenly rather than at random", () => {
    const counts = new Map<number, number>()
    for (const plot of plan()) counts.set(plot.species, (counts.get(plot.species) ?? 0) + 1)
    expect(counts.size).toBe(3)
    // A shuffled bag can only ever be one off between kinds.
    const tallies = [...counts.values()]
    expect(Math.max(...tallies) - Math.min(...tallies)).toBeLessThanOrEqual(1)
  })

  it("scatters the reveal order — it never sweeps across the screen", () => {
    /** How strongly the reveal index tracks a coordinate: ±1 is a clean sweep. */
    const drift = (values: number[]) => {
      const n = values.length
      const mean = values.reduce((a, b) => a + b, 0) / n
      const midIndex = (n - 1) / 2
      let top = 0
      let spread = 0
      let indexSpread = 0
      for (let i = 0; i < n; i += 1) {
        const dv = (values[i] as number) - mean
        const di = i - midIndex
        top += di * dv
        spread += dv * dv
        indexSpread += di * di
      }
      return Math.abs(top) / (Math.sqrt(spread * indexSpread) || 1)
    }
    // Denser than the shipping config on purpose: ten well-spread flowers
    // cannot sweep, so only a crowded garden can show that this one does not.
    const crowded = {
      ...bloomConfig,
      bloomCount: { min: 24, max: 24 },
      plotSize: { desktop: 200, tablet: 200, mobile: 200 },
    }
    for (let seed = 1; seed <= 12; seed += 1) {
      const plots = planGarden(1440, 900, "desktop", crowded, 3, seed)
      expect(plots.length).toBe(24)
      // A row-by-row reveal marches down the screen; farthest-first must not.
      expect(drift(plots.map((plot) => plot.y))).toBeLessThan(0.5)
      expect(drift(plots.map((plot) => plot.x))).toBeLessThan(0.5)
    }

    // …and the order mode that *is* a sweep still reads as one, so the
    // measure above is actually capable of catching it.
    const ground = planGarden(1440, 900, "desktop", { ...crowded, order: "ground" }, 3, 1)
    expect(drift(ground.map((plot) => plot.y))).toBeGreaterThan(0.9)
  })

  it("leaves clear space between every pair of flowers", () => {
    const { reach, spread } = bloomConfig.packing
    for (const [w, h, bp] of SCREENS) {
      for (let seed = 1; seed <= 8; seed += 1) {
        const plots = planGarden(w, h, bp, bloomConfig, 3, seed)
        for (let i = 0; i < plots.length; i += 1) {
          for (let j = i + 1; j < plots.length; j += 1) {
            const a = plots[i] as Plot
            const b = plots[j] as Plot
            // Measured on the boxes' half-diagonals, so this rules out the
            // corner clipping that a size/2 circle check let through.
            const clear = (a.size + b.size) * reach * spread
            // The ceiling is set from exactly this bound, so allow a float's
            // worth of slack rather than comparing for equality.
            expect(gap(a, b)).toBeGreaterThan(clear - 1e-6)
          }
        }
      }
    }
  })

  it("keeps a flower inside its share of the viewport, on every device", () => {
    for (const [w, h, bp] of SCREENS) {
      const widest = Math.max(...planGarden(w, h, bp, bloomConfig, 3, 7).map((plot) => plot.size))
      expect(widest).toBeLessThanOrEqual(
        Math.min(w, h) * bloomConfig.bloomCap[bp] * bloomConfig.bloomScale[1] + 1e-6,
      )
    }
  })

  it("plants around the panel rather than under it", () => {
    // The gate's panel as the live DOM reports it, phone and desktop.
    const cases = [
      [
        1440,
        900,
        "desktop",
        [
          { x: 666, y: 265, width: 108, height: 37 },
          { x: 678, y: 334, width: 85, height: 173 },
          { x: 535, y: 539, width: 371, height: 44 },
          { x: 639, y: 615, width: 162, height: 20 },
        ],
      ],
      [
        390,
        844,
        "mobile",
        [
          { x: 141, y: 211, width: 108, height: 37 },
          { x: 153, y: 280, width: 85, height: 173 },
          { x: 16, y: 485, width: 358, height: 96 },
          { x: 114, y: 613, width: 162, height: 20 },
        ],
      ],
    ] as const
    for (const [w, h, bp, panel] of cases) {
      for (let seed = 1; seed <= 8; seed += 1) {
        const plots = planGarden(w, h, bp, bloomConfig, 3, seed, panel as readonly KeepOut[])
        expect(plots.length).toBeGreaterThanOrEqual(min)
        for (const plot of plots) {
          for (const box of panel) {
            const inside =
              plot.x > box.x &&
              plot.x < box.x + box.width &&
              plot.y > box.y &&
              plot.y < box.y + box.height
            expect(inside).toBe(false)
          }
        }
      }
    }
  })

  it("still fills the garden when the panel leaves nowhere to stand", () => {
    // A keep-out swallowing the whole gate: the count wins over the standoff.
    const plots = planGarden(390, 844, "mobile", bloomConfig, 3, 3, [
      { x: 0, y: 0, width: 390, height: 844 },
    ])
    expect(plots.length).toBeGreaterThanOrEqual(min)
  })

  it("deals every flower its own body inks, from the petal role only", () => {
    const petal = new Set(BLOOM_ROLE_INKS.petal)
    const wanted = Math.min(bloomConfig.mix.bodyInks, BLOOM_ROLE_INKS.petal.length)
    for (let seed = 1; seed <= 8; seed += 1) {
      const plots = planGarden(1440, 900, "desktop", bloomConfig, 3, seed)
      for (const plot of plots) {
        expect(plot.inks).toHaveLength(wanted)
        // A stem must stay green, so the greens are never dealt as a body.
        for (const ink of plot.inks) expect(petal.has(ink)).toBe(true)
        // The dominant ink is plot.inks[0]; repeats there would waste a draw.
        expect(new Set(plot.inks).size).toBe(wanted)
      }
      // Across a garden the bag should spread, not settle on one colour.
      expect(new Set(plots.map((p) => p.inks[0])).size).toBeGreaterThan(1)
    }
  })

  it("keeps every palette role pointing at a real ink", () => {
    const roles = Object.values(BLOOM_ROLE_INKS).flat()
    expect(roles.length).toBeGreaterThan(0)
    for (const index of roles) {
      expect(index).toBeGreaterThanOrEqual(0)
      expect(BLOOM_INKS[index]).toMatch(/^--bloom-ink-/)
    }
    // The flat list is what a dot's ink byte indexes into.
    expect(BLOOM_INKS.length).toBeLessThanOrEqual(256)
    expect(new Set(BLOOM_INKS).size).toBe(BLOOM_INKS.length)
  })

  it("still honours an explicit order mode", () => {
    const ground = planGarden(1440, 900, "desktop", { ...bloomConfig, order: "ground" }, 3)
    expect(ground[0]?.y ?? 0).toBeGreaterThan(ground[ground.length - 1]?.y ?? 0)
  })

  it("survives a degenerate viewport", () => {
    expect(plan(0, 0)).toEqual([])
    expect(planGarden(1440, 900, "desktop", bloomConfig, 0)).toEqual([])
  })
})
