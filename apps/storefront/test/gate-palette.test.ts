import { describe, expect, it } from "vitest"
import {
  buildGrain,
  buildSnapLut,
  DEFAULT_PALETTE_MODE,
  hexToRgb255,
  lutIndex,
  MONO_FALLBACK,
  type Rgb255,
  readTokenRgb,
  SWATCH_NAMES,
  SWATCHES,
  snapColor,
  snapMono,
  toRgb255,
} from "@/components/gate/pixel/palette"

// Every pixel the gate shows has to be one of these tones, a tone already in
// the palette has to survive the snap untouched, and the whole picture is grey
// except for the one hue the light is made of.

const ALL: Rgb255[] = SWATCH_NAMES.map((name) => hexToRgb255(SWATCHES[name]))
const luminance = ([r, g, b]: Rgb255) => 0.2126 * r + 0.7152 * g + 0.0722 * b

describe("SWATCHES", () => {
  it("are six-digit hex colours", () => {
    for (const name of SWATCH_NAMES) expect(SWATCHES[name]).toMatch(/^#[0-9a-f]{6}$/)
  })

  it("keep every distinct colour in its own lookup cell", () => {
    const cells = new Map<number, string>()
    for (const name of SWATCH_NAMES) {
      const [r, g, b] = hexToRgb255(SWATCHES[name])
      const cell = lutIndex(r, g, b)
      const other = cells.get(cell)
      if (other !== undefined) expect(other).toBe(SWATCHES[name])
      cells.set(cell, SWATCHES[name])
    }
  })

  it("climb, within each ramp, from dark to light", () => {
    const ramps: Record<string, string[]> = {}
    for (const name of SWATCH_NAMES) {
      const group = name.replace(/[0-9]+$/, "")
      const list = ramps[group] ?? []
      list.push(name)
      ramps[group] = list
    }
    // Every swatch belongs to a named ramp, and each ramp is at least a pair.
    // "s" is the exception: those are the arcade's inks, hues not a ramp.
    for (const [group, names] of Object.entries(ramps)) {
      expect(names.length, group).toBeGreaterThan(1)
      if (group === "s") continue
      for (let i = 1; i < names.length; i++) {
        const before = hexToRgb255(SWATCHES[(names[i - 1] ?? "d0") as keyof typeof SWATCHES])
        const here = hexToRgb255(SWATCHES[(names[i] ?? "d0") as keyof typeof SWATCHES])
        expect(luminance(here), `${group} ${i}`).toBeGreaterThan(luminance(before))
      }
    }
  })

  it("is a dark room: the darkest tone is nearly the ground", () => {
    expect(luminance(hexToRgb255(SWATCHES.d0))).toBeLessThan(16)
    expect(luminance(hexToRgb255(SWATCHES.c6))).toBeGreaterThan(220)
  })

  it("are the default mode", () => {
    expect(DEFAULT_PALETTE_MODE).toBe("color")
  })
})

describe("snapColor", () => {
  const lut = buildSnapLut([[0, 0, 0], ...ALL, ...ALL])

  it("dedupes and counts the ground", () => {
    const distinct = new Set(SWATCH_NAMES.map((name) => SWATCHES[name])).size
    expect(lut.count).toBe(distinct + 1)
  })

  it("leaves palette colours exactly as they are", () => {
    const entries: Rgb255[] = [[0, 0, 0], ...ALL]
    const data = new Uint8ClampedArray(entries.length * 4)
    entries.forEach(([r, g, b], i) => {
      data[i * 4] = r
      data[i * 4 + 1] = g
      data[i * 4 + 2] = b
      data[i * 4 + 3] = 255
    })
    const before = Array.from(data)
    snapColor(data, entries.length, lut)
    expect(Array.from(data)).toEqual(before)
  })

  it("resolves a blend to a palette colour, and makes it opaque", () => {
    const skin = hexToRgb255(SWATCHES.w4)
    const data = new Uint8ClampedArray([
      Math.round(skin[0] / 2),
      Math.round(skin[1] / 2),
      Math.round(skin[2] / 2),
      128,
      250,
      250,
      250,
      255,
    ])
    snapColor(data, 2, lut)
    const palette = new Set([...ALL, [0, 0, 0] as Rgb255].map(([r, g, b]) => `${r},${g},${b}`))
    expect(palette.has(`${data[0]},${data[1]},${data[2]}`)).toBe(true)
    expect(palette.has(`${data[4]},${data[5]},${data[6]}`)).toBe(true)
    expect(data[3]).toBe(255)
    expect(data[7]).toBe(255)
  })

  it("grains the picture without leaving the palette", () => {
    // Wide enough to reach across a gap in the ramp, which is the point of it.
    const tile = buildGrain(24)
    expect(tile.length).toBe(64 * 64)
    expect(Math.max(...tile)).toBeGreaterThan(0)
    expect(Math.min(...tile)).toBeLessThan(0)

    const width = 16
    const flat = new Uint8ClampedArray(width * 16 * 4)
    // Half-way between two neighbouring tones, where grain does its work.
    const lower = hexToRgb255(SWATCHES.w3)
    const upper = hexToRgb255(SWATCHES.w4)
    for (let i = 0; i < flat.length; i += 4) {
      flat[i] = Math.round((lower[0] + upper[0]) / 2)
      flat[i + 1] = Math.round((lower[1] + upper[1]) / 2)
      flat[i + 2] = Math.round((lower[2] + upper[2]) / 2)
      flat[i + 3] = 255
    }
    snapColor(flat, width, lut, { tile, frame: 3 })
    const palette = new Set([...ALL, [0, 0, 0] as Rgb255].map(([r, g, b]) => `${r},${g},${b}`))
    const seen = new Set<string>()
    for (let i = 0; i < flat.length; i += 4) {
      const tone = `${flat[i]},${flat[i + 1]},${flat[i + 2]}`
      expect(palette.has(tone)).toBe(true)
      seen.add(tone)
    }
    // A flat field must break into more than one tone, or the grain does nothing.
    expect(seen.size).toBeGreaterThan(1)
  })
})

describe("snapMono", () => {
  const tones: readonly [Rgb255, Rgb255, Rgb255] = [
    [0, 0, 0],
    [231, 231, 231],
    [255, 255, 255],
  ]

  it("maps every pixel to one of the three tones, darkness to the ground", () => {
    const width = 8
    const data = new Uint8ClampedArray(width * 4 * 4)
    for (let i = 0; i < data.length; i += 4) {
      const v = (i / 4) % width < 4 ? 0 : 200
      data[i] = v
      data[i + 1] = v
      data[i + 2] = v
      data[i + 3] = 255
    }
    snapMono(data, width, tones)
    for (let i = 0; i < data.length; i += 4) {
      const x = (i / 4) % width
      const tone = `${data[i]},${data[i + 1]},${data[i + 2]}`
      expect(["0,0,0", "231,231,231", "255,255,255"]).toContain(tone)
      if (x < 4) expect(tone).toBe("0,0,0")
    }
  })
})

function stubContext(pixel: number[] | null): CanvasRenderingContext2D {
  const stub = {
    canvas: { width: 0, height: 0 },
    fillStyle: "#000000",
    fillRect() {},
    getImageData() {
      if (pixel === null) throw new Error("tainted")
      return { data: Uint8ClampedArray.from(pixel) }
    },
  }
  return stub as unknown as CanvasRenderingContext2D
}

describe("readTokenRgb", () => {
  it("reads the pixel the browser painted", () => {
    const rgb = readTokenRgb(
      stubContext([237, 230, 210, 255]),
      "oklch(0.93 0 0)",
      MONO_FALLBACK.dot,
    )
    expect(toRgb255(rgb)).toEqual([237, 230, 210])
  })

  it("falls back when the browser rejected the colour", () => {
    expect(readTokenRgb(stubContext([1, 2, 3, 255]), "not-a-colour", MONO_FALLBACK.glow)).toBe(
      MONO_FALLBACK.glow,
    )
  })

  it("falls back when the canvas cannot be read", () => {
    expect(readTokenRgb(stubContext(null), "oklch(0 0 0)", MONO_FALLBACK.bg)).toBe(MONO_FALLBACK.bg)
  })
})
