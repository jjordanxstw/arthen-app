import { describe, expect, it } from "vitest"
import { bloomConfig } from "../src/components/gate/bloom/config"
import { planGarden, plotGrid } from "../src/components/gate/bloom/garden"

const { min, max } = bloomConfig.bloomCount

describe("plot grid", () => {
  it("lands near the requested plot size on a normal viewport", () => {
    const [cols, rows] = plotGrid(1440, 900, 300, min, max)
    expect(cols).toBe(5)
    expect(rows).toBe(3)
  })

  it("never exceeds the flower cap, however wide the screen", () => {
    for (const [w, h] of [
      [3840, 2160],
      [5120, 1440],
      [1440, 900],
      [390, 844],
    ] as const) {
      const [cols, rows] = plotGrid(w, h, 240, min, max)
      expect(cols * rows).toBeLessThanOrEqual(max)
      expect(cols * rows).toBeGreaterThanOrEqual(min)
      expect(cols).toBeGreaterThanOrEqual(1)
      expect(rows).toBeGreaterThanOrEqual(1)
    }
  })

  it("still plants the minimum on a tiny viewport", () => {
    const [cols, rows] = plotGrid(320, 480, 300, min, max)
    expect(cols * rows).toBeGreaterThanOrEqual(min)
  })
})

describe("garden layout", () => {
  const plan = (w = 1440, h = 900, seed?: number) =>
    planGarden(w, h, bloomConfig.plotSize.desktop, bloomConfig, 3, seed)

  it("plants one flower per plot, inside the viewport", () => {
    const plots = plan()
    const [cols, rows] = plotGrid(1440, 900, bloomConfig.plotSize.desktop, min, max)
    expect(plots).toHaveLength(cols * rows)
    for (const plot of plots) {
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

  it("scatters the reveal order — never two neighbours back to back", () => {
    const plots = plan()
    const [cols, rows] = plotGrid(1440, 900, bloomConfig.plotSize.desktop, min, max)
    const cell = Math.min(1440 / cols, 900 / rows)
    const hops = plots
      .slice(1)
      .map((plot, i) => Math.hypot(plot.x - (plots[i]?.x ?? 0), plot.y - (plots[i]?.y ?? 0)))
    // A row-by-row order would average roughly one cell per hop; farthest-
    // first has to jump much further than that.
    const mean = hops.reduce((a, b) => a + b, 0) / hops.length
    expect(mean).toBeGreaterThan(cell * 1.8)
  })

  it("still honours an explicit order mode", () => {
    const ground = planGarden(
      1440,
      900,
      bloomConfig.plotSize.desktop,
      {
        ...bloomConfig,
        order: "ground",
      },
      3,
    )
    expect(ground[0]?.y ?? 0).toBeGreaterThan(ground[ground.length - 1]?.y ?? 0)
  })

  it("survives a degenerate viewport", () => {
    expect(plan(0, 0)).toEqual([])
    expect(planGarden(1440, 900, 300, bloomConfig, 0)).toEqual([])
  })
})
