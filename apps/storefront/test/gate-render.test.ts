import { describe, expect, it } from "vitest"
import {
  ball,
  bounds,
  box,
  type Mesh,
  merge,
  plane,
  quad,
  rotateY,
  translate,
  tube,
} from "@/components/gate/pixel/gfx/mesh"
import {
  clearTarget,
  createTarget,
  draw,
  type Material,
  project,
  resolveFrame,
} from "@/components/gate/pixel/gfx/render"
import { hexToRgb255, type Rgb255, SWATCH_NAMES, SWATCHES } from "@/components/gate/pixel/palette"

// The software rasteriser is the whole picture: if it stops shading onto the
// palette, or stops respecting the z-buffer, or starts drawing the inside of
// things, nothing else in the gate matters. These pin the parts that are easy
// to break and impossible to notice in a still.

const FLAT: Material = { ramp: ["d0", "d3", "c2", "c6"], ambient: 0.25, spread: 0.75 }
const LIGHT = { direction: [0, 1, 0] as const }

const PALETTE = new Set(
  [[0, 0, 0] as Rgb255, ...SWATCH_NAMES.map((n) => hexToRgb255(SWATCHES[n]))].map(
    ([r, g, b]) => `${r},${g},${b}`,
  ),
)

/** A camera above and in front of the origin, looking down at it. */
function overhead(width: number, height: number) {
  return resolveFrame(
    { eye: [0, 1.8, 2.4], target: [0, 0, 0], fov: 60, shiftX: 0, shiftY: 0 },
    width,
    height,
  )
}

function pixelAt(target: ReturnType<typeof createTarget>, x: number, y: number): string {
  const i = (y * target.width + x) * 4
  return `${target.color[i]},${target.color[i + 1]},${target.color[i + 2]}`
}

describe("mesh builders", () => {
  it("build closed boxes, tubes, planes and balls with sane counts", () => {
    expect(box([0, 0, 0], [1, 1, 1], FLAT).tris).toHaveLength(12)
    expect(quad([0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], FLAT).tris).toHaveLength(2)
    expect(plane([0, 0], [1, 1], 0, [3, 2], FLAT).tris).toHaveLength(12)
    const cyl = tube(
      [
        { y: 0, radius: 1 },
        { y: 1, radius: 1 },
      ],
      8,
      FLAT,
    )
    // Eight side quads plus a capped top.
    expect(cyl.tris).toHaveLength(8 * 2 + 8)
    expect(ball(1, 4, 6, FLAT).points.length).toBeGreaterThan(20)
  })

  it("place and turn what they are given", () => {
    const moved = translate(box([0, 0, 0], [1, 1, 1], FLAT), [5, 0, -2])
    const b = bounds(moved)
    expect(b.min).toEqual([5, 0, -2])
    expect(b.max).toEqual([6, 1, -1])
    const turned = rotateY(box([0, 0, 0], [1, 0, 0], FLAT), Math.PI / 2)
    const t = bounds(turned)
    expect(t.min[2]).toBeCloseTo(-1, 9)
    expect(t.max[0]).toBeCloseTo(0, 9)
  })

  it("merge without losing or crossing triangles", () => {
    const one = box([0, 0, 0], [1, 1, 1], FLAT)
    const two = translate(one, [3, 0, 0])
    const both = merge(one, two)
    expect(both.points).toHaveLength(one.points.length * 2)
    expect(both.tris).toHaveLength(one.tris.length * 2)
    for (const tri of both.tris) {
      for (const index of [tri.a, tri.b, tri.c]) {
        expect(index).toBeGreaterThanOrEqual(0)
        expect(index).toBeLessThan(both.points.length)
      }
    }
  })
})

describe("the camera frame", () => {
  it("puts the aim on the axis and keeps the horizon level", () => {
    const frame = overhead(100, 100)
    const centre = project(frame, [0, 0, 0])
    expect(centre.x).toBeCloseTo(50, 6)
    expect(centre.y).toBeCloseTo(50, 6)
    expect(centre.depth).toBeCloseTo(3, 6)
    // A point beside the aim lands beside it, and the further one lands nearer
    // the middle, because that is what perspective is.
    const near = project(frame, [0.5, 0, 1.5])
    const far = project(frame, [0.5, 0, -1.5])
    expect(near.x).toBeGreaterThan(50)
    expect(far.x).toBeGreaterThan(50)
    expect(near.x - 50).toBeGreaterThan(far.x - 50)
  })

  it("moves the whole picture when the lens is shifted, without turning it", () => {
    const straight = overhead(100, 100)
    const shifted = resolveFrame(
      { eye: [0, 1.8, 2.4], target: [0, 0, 0], fov: 60, shiftX: 0.4, shiftY: -0.2 },
      100,
      100,
    )
    expect(shifted.forward).toEqual(straight.forward)
    expect(shifted.originX - straight.originX).toBeCloseTo(20, 6)
    expect(shifted.originY - straight.originY).toBeCloseTo(10, 6)
  })
})

describe("draw", () => {
  const size = 48

  function render(meshes: readonly Mesh[]) {
    const target = createTarget(size, size)
    clearTarget(target, [0, 0, 0])
    draw(target, meshes, overhead(size, size), { lights: [LIGHT] })
    return target
  }

  it("paints only palette tones, and nothing outside the geometry", () => {
    const target = render([plane([-0.5, -0.5], [0.5, 0.5], 0, [2, 2], FLAT)])
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) expect(PALETTE.has(pixelAt(target, x, y))).toBe(true)
    }
    // The quad covers the middle and leaves the corners on the ground.
    expect(pixelAt(target, 24, 24)).not.toBe("0,0,0")
    expect(pixelAt(target, 0, 0)).toBe("0,0,0")
  })

  it("lets the nearer surface win, whichever order it is given in", () => {
    const low = plane([-2, -2], [2, 2], 0, [1, 1], { ramp: ["d0", "d0"], ambient: 1 })
    const high = plane([-2, -2], [2, 2], 0.5, [1, 1], { ramp: ["c6", "c6"], ambient: 1 })
    const white = `${hexToRgb255(SWATCHES.c6).join(",")}`
    expect(pixelAt(render([low, high]), 24, 24)).toBe(white)
    expect(pixelAt(render([high, low]), 24, 24)).toBe(white)
  })

  it("culls back faces unless the material asks not to", () => {
    // The same square in front of the camera, wound to face away from it.
    const facingAway = (material: Material) =>
      quad([-2, 0, -2], [2, 0, -2], [2, 0, 2], [-2, 0, 2], material)
    expect(pixelAt(render([facingAway({ ramp: ["c6", "c6"], ambient: 1 })]), 24, 24)).toBe("0,0,0")
    const both = facingAway({ ramp: ["c6", "c6"], ambient: 1, doubleSided: true })
    expect(pixelAt(render([both]), 24, 24)).not.toBe("0,0,0")
  })

  it("shades along the ramp: a lit face is brighter than one in shadow", () => {
    const lit = render([plane([-2, -2], [2, 2], 0, [1, 1], FLAT)])
    const dim = render([plane([-2, -2], [2, 2], 0, [1, 1], { ...FLAT, ambient: 0.25, spread: 0 })])
    const brightness = (p: string) => p.split(",").reduce((sum, v) => sum + Number(v), 0)
    expect(brightness(pixelAt(lit, 24, 24))).toBeGreaterThan(brightness(pixelAt(dim, 24, 24)))
  })

  it("falls off with distance from the lamp when it is given one", () => {
    const near = createTarget(size, size)
    const far = createTarget(size, size)
    const mesh = plane([-2, -2], [2, 2], 0, [1, 1], FLAT)
    const frame = overhead(size, size)
    for (const [target, at] of [
      [near, [0, 0.4, 0]],
      [far, [0, 8, 0]],
    ] as const) {
      clearTarget(target, [0, 0, 0])
      draw(target, [mesh], frame, { lights: [{ ...LIGHT, at, radius: 1 }] })
    }
    const brightness = (p: string) => p.split(",").reduce((sum, v) => sum + Number(v), 0)
    expect(brightness(pixelAt(near, 24, 24))).toBeGreaterThan(brightness(pixelAt(far, 24, 24)))
  })

  it("keeps a stippled material see-through", () => {
    const solid = render([plane([-2, -2], [2, 2], 0, [1, 1], { ramp: ["c6", "c6"], ambient: 1 })])
    const misty = render([
      plane([-2, -2], [2, 2], 0, [1, 1], { ramp: ["c6", "c6"], ambient: 1, stipple: 0.25 }),
    ])
    const count = (target: ReturnType<typeof createTarget>) => {
      let painted = 0
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) if (pixelAt(target, x, y) !== "0,0,0") painted += 1
      }
      return painted
    }
    expect(count(misty)).toBeGreaterThan(0)
    expect(count(misty)).toBeLessThan(count(solid) * 0.5)
  })

  it("survives geometry that crosses behind the lens", () => {
    // A plane running from well behind the camera to well in front of it.
    const through = plane([-2, -20], [2, 20], 1.5, [1, 12], { ...FLAT, doubleSided: true })
    const target = render([through])
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) expect(PALETTE.has(pixelAt(target, x, y))).toBe(true)
    }
  })
})

describe("more than one light", () => {
  const size = 32
  const brightness = (target: ReturnType<typeof createTarget>) => {
    const i = (16 * size + 16) * 4
    return (target.color[i] ?? 0) + (target.color[i + 1] ?? 0) + (target.color[i + 2] ?? 0)
  }
  const render = (lights: Parameters<typeof draw>[3]["lights"]) => {
    const target = createTarget(size, size)
    clearTarget(target, [0, 0, 0])
    draw(target, [plane([-2, -2], [2, 2], 0, [1, 1], FLAT)], overhead(size, size), { lights })
    return target
  }

  it("sums what each one gives, and weights them", () => {
    const one = brightness(render([{ direction: [0, 1, 0], weight: 0.5 }]))
    const two = brightness(
      render([
        { direction: [0, 1, 0], weight: 0.5 },
        { direction: [0, 1, 0], weight: 0.5 },
      ]),
    )
    expect(two).toBeGreaterThan(one)
  })

  it("leaves a face no light reaches on its ambient alone", () => {
    // Both lights come from below a face that points up.
    const dark = brightness(render([{ direction: [0, -1, 0] }, { direction: [0, -1, 0] }]))
    const lit = brightness(render([{ direction: [0, 1, 0] }]))
    expect(dark).toBeLessThan(lit)
    expect(dark).toBeGreaterThan(0)
  })
})

describe("cutout", () => {
  const size = 32
  it("declines the pixels it is asked to, and keeps the rest", () => {
    const count = (material: Material) => {
      const target = createTarget(size, size)
      clearTarget(target, [0, 0, 0])
      draw(target, [plane([-2, -2], [2, 2], 0, [1, 1], material)], overhead(size, size), {
        lights: [LIGHT],
      })
      let painted = 0
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const i = (y * size + x) * 4
          if (
            (target.color[i] ?? 0) + (target.color[i + 1] ?? 0) + (target.color[i + 2] ?? 0) >
            0
          ) {
            painted += 1
          }
        }
      }
      return painted
    }
    const whole = count(FLAT)
    const holed = count({ ...FLAT, cutout: (u) => u < 0.5 })
    expect(holed).toBeGreaterThan(0)
    expect(holed).toBeLessThan(whole * 0.75)
  })
})
