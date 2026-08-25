import { describe, expect, it } from "vitest"
import { clothConfig } from "../src/components/gate/cloth/config"
import type { ClothParams } from "../src/components/gate/cloth/engine"
import { ClothEngine } from "../src/components/gate/cloth/engine"
import { buildStitches, flattenPath, resample } from "../src/components/gate/cloth/motif"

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

const COLS = 48
const ROWS = 32
const WIDTH = 1360
const HEIGHT = 760

const build = () => buildStitches(clothConfig.motif, COLS, ROWS, WIDTH, HEIGHT)

describe("motif path flattening", () => {
  it("turns each subpath into its own polyline", () => {
    const polys = flattenPath("M0 0 L10 0 M0 10 L10 10", 8)
    expect(polys).toHaveLength(2)
    expect(polys[0]).toEqual([0, 0, 10, 0])
  })

  it("subdivides curves into the requested number of segments", () => {
    const [poly] = flattenPath("M0 0 Q5 10 10 0", 8)
    expect(poly).toHaveLength((8 + 1) * 2)
    // Endpoints are exact; the apex of this quadratic sits at y = 5.
    expect(poly?.slice(0, 2)).toEqual([0, 0])
    expect(poly?.slice(-2)).toEqual([10, 0])
    expect(poly?.[9]).toBeCloseTo(5, 5)
  })

  it("closes a Z back to the subpath start", () => {
    const [poly] = flattenPath("M0 0 L10 0 L10 10 Z", 4)
    expect(poly?.slice(-2)).toEqual([0, 0])
  })

  it("resamples at even arc length", () => {
    const points = resample([0, 0, 100, 0], 10)
    expect(points).toHaveLength(22)
    expect(points[2]).toBeCloseTo(10, 5)
    expect(points[20]).toBeCloseTo(100, 5)
  })
})

describe("stitch binding", () => {
  it("binds every stitch to a real cell with in-range weights", () => {
    const stitches = build()
    expect(stitches.count).toBeGreaterThan(50)
    for (let k = 0; k < stitches.count; k += 1) {
      const i = stitches.cell[k * 2] as number
      const j = stitches.cell[k * 2 + 1] as number
      expect(i).toBeGreaterThanOrEqual(0)
      expect(i).toBeLessThanOrEqual(COLS - 2)
      expect(j).toBeGreaterThanOrEqual(0)
      expect(j).toBeLessThanOrEqual(ROWS - 2)
      const tx = stitches.weight[k * 2] as number
      const ty = stitches.weight[k * 2 + 1] as number
      expect(tx).toBeGreaterThanOrEqual(0)
      expect(tx).toBeLessThanOrEqual(1)
      expect(ty).toBeGreaterThanOrEqual(0)
      expect(ty).toBeLessThanOrEqual(1)
    }
  })

  it("marks exactly one seam per subpath", () => {
    const stitches = build()
    let seams = 0
    for (let k = 0; k < stitches.count; k += 1) if (stitches.seam[k] === 1) seams += 1
    expect(seams).toBe(clothConfig.motif.paths.length)
  })

  it("keeps the motif's proportions on any sheet aspect", () => {
    // Resolve stitches against a rest-state cloth and measure the pixel bbox.
    const aspectOf = (sheetWidth: number, sheetHeight: number) => {
      const cloth = new ClothEngine(COLS, ROWS, sheetWidth, sheetHeight, params)
      const stitches = buildStitches(clothConfig.motif, COLS, ROWS, sheetWidth, sheetHeight)
      let minX = Number.POSITIVE_INFINITY
      let maxX = Number.NEGATIVE_INFINITY
      let minY = Number.POSITIVE_INFINITY
      let maxY = Number.NEGATIVE_INFINITY
      for (let k = 0; k < stitches.count; k += 1) {
        const i = stitches.cell[k * 2] as number
        const j = stitches.cell[k * 2 + 1] as number
        const p00 = j * COLS + i
        const tx = stitches.weight[k * 2] as number
        const ty = stitches.weight[k * 2 + 1] as number
        const x =
          (1 - tx) * (1 - ty) * (cloth.pos[p00 * 2] as number) +
          tx * (1 - ty) * (cloth.pos[(p00 + 1) * 2] as number) +
          (1 - tx) * ty * (cloth.pos[(p00 + COLS) * 2] as number) +
          tx * ty * (cloth.pos[(p00 + COLS + 1) * 2] as number)
        const y =
          (1 - tx) * (1 - ty) * (cloth.pos[p00 * 2 + 1] as number) +
          tx * (1 - ty) * (cloth.pos[(p00 + 1) * 2 + 1] as number) +
          (1 - tx) * ty * (cloth.pos[(p00 + COLS) * 2 + 1] as number) +
          tx * ty * (cloth.pos[(p00 + COLS + 1) * 2 + 1] as number)
        minX = Math.min(minX, x)
        maxX = Math.max(maxX, x)
        minY = Math.min(minY, y)
        maxY = Math.max(maxY, y)
      }
      return (maxX - minX) / (maxY - minY)
    }

    // A landscape desktop gate and a portrait phone gate must draw the same
    // shape — the binding compensates for aspect instead of stretching it.
    expect(aspectOf(1360, 760)).toBeCloseTo(aspectOf(900, 1200), 1)
  })

  it("resolves to finite positions on a deformed, partly torn cloth", () => {
    const cloth = new ClothEngine(COLS, ROWS, WIDTH, HEIGHT, params)
    const stitches = build()
    for (let f = 0; f < 200; f += 1) {
      cloth.drag(WIDTH / 2, HEIGHT / 2, (f % 2 ? 1 : -1) * 400, 200)
      cloth.step()
    }
    expect(cloth.tornRatio()).toBeGreaterThan(0)

    for (let k = 0; k < stitches.count; k += 1) {
      const i = stitches.cell[k * 2] as number
      const j = stitches.cell[k * 2 + 1] as number
      const p00 = j * COLS + i
      const tx = stitches.weight[k * 2] as number
      const ty = stitches.weight[k * 2 + 1] as number
      const x =
        (1 - tx) * (1 - ty) * (cloth.pos[p00 * 2] as number) +
        tx * (1 - ty) * (cloth.pos[(p00 + 1) * 2] as number) +
        (1 - tx) * ty * (cloth.pos[(p00 + COLS) * 2] as number) +
        tx * ty * (cloth.pos[(p00 + COLS + 1) * 2] as number)
      expect(Number.isFinite(x)).toBe(true)
    }
  })
})

describe("cell to constraint lookup", () => {
  it("points at the constraints that actually leave each point", () => {
    const cloth = new ClothEngine(6, 5, 600, 500, params)
    for (let j = 0; j < cloth.rows; j += 1) {
      for (let i = 0; i < cloth.cols; i += 1) {
        const p = j * cloth.cols + i
        const h = cloth.cellH[p] as number
        const v = cloth.cellV[p] as number
        if (i < cloth.cols - 1) {
          expect(cloth.pairs[h * 2]).toBe(p)
          expect(cloth.pairs[h * 2 + 1]).toBe(p + 1)
        } else {
          expect(h).toBe(-1)
        }
        if (j < cloth.rows - 1) {
          expect(cloth.pairs[v * 2]).toBe(p)
          expect(cloth.pairs[v * 2 + 1]).toBe(p + cloth.cols)
        } else {
          expect(v).toBe(-1)
        }
      }
    }
  })
})
