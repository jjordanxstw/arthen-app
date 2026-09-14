import { describe, expect, it } from "vitest"
import { resolveGrid } from "@/components/gate/pixel/grid"
import { PRESETS } from "@/components/gate/pixel/presets"

// Every coarse pixel must be an exact integer block of device pixels, the
// grid must cover the canvas, and it must stay under the GPU budget on every
// shape of screen the gate actually meets.

const SCREENS: readonly { name: string; width: number; height: number; dpr: number }[] = [
  { name: "laptop", width: 1440, height: 900, dpr: 1 },
  { name: "laptop retina", width: 1440, height: 900, dpr: 2 },
  { name: "desktop", width: 1920, height: 1080, dpr: 1 },
  { name: "wide", width: 2560, height: 1440, dpr: 1.5 },
  { name: "small laptop", width: 1280, height: 720, dpr: 1.25 },
  { name: "tablet portrait", width: 768, height: 1024, dpr: 2 },
  { name: "tall monitor", width: 1080, height: 1920, dpr: 1 },
  { name: "phone", width: 390, height: 844, dpr: 2 },
  { name: "small phone", width: 360, height: 640, dpr: 1 },
  { name: "tiny phone", width: 320, height: 568, dpr: 2 },
  { name: "phone sideways", width: 844, height: 390, dpr: 2 },
]

describe("resolveGrid", () => {
  for (const [name, preset] of Object.entries(PRESETS)) {
    for (const screen of SCREENS) {
      it(`${name} on ${screen.name}: integer blocks covering the canvas within budget`, () => {
        const deviceWidth = Math.round(screen.width * screen.dpr)
        const deviceHeight = Math.round(screen.height * screen.dpr)
        const grid = resolveGrid({ deviceWidth, deviceHeight, preset })
        expect(Number.isInteger(grid.block)).toBe(true)
        expect(grid.block).toBeGreaterThanOrEqual(2)
        expect(grid.cols * grid.block).toBeGreaterThanOrEqual(deviceWidth)
        expect((grid.cols - 1) * grid.block).toBeLessThan(deviceWidth)
        expect(grid.rows * grid.block).toBeGreaterThanOrEqual(deviceHeight)
        expect((grid.rows - 1) * grid.block).toBeLessThan(deviceHeight)
        expect(grid.cols * grid.rows).toBeLessThanOrEqual(preset.maxPixels)
        expect(grid.cols).toBeGreaterThanOrEqual(64)
      })
    }
  }

  it("aims for the preset's columns when the budget allows", () => {
    const grid = resolveGrid({ deviceWidth: 1440, deviceHeight: 900, preset: PRESETS.desktop })
    expect(grid.block).toBe(3)
    expect(grid.cols).toBe(480)
  })

  it("coarsens a tall canvas until it fits the budget", () => {
    const grid = resolveGrid({ deviceWidth: 1080, deviceHeight: 1920, preset: PRESETS.tablet })
    expect(grid.block).toBeGreaterThan(Math.round(1080 / PRESETS.tablet.targetCols))
    expect(grid.cols * grid.rows).toBeLessThanOrEqual(PRESETS.tablet.maxPixels)
  })

  it("never lets a pixel be smaller than two device pixels", () => {
    const grid = resolveGrid({ deviceWidth: 200, deviceHeight: 100, preset: PRESETS.desktop })
    expect(grid.block).toBe(2)
  })
})
