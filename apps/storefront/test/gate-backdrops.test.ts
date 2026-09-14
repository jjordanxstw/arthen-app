import { describe, expect, it } from "vitest"
import type { Backdrop, BackdropState } from "@/components/gate/pixel/backdrop"
import { TEMPLE } from "@/components/gate/pixel/backdrops/temple"
import {
  SCENE as TEMPLE_SCENE,
  currentFit as templeFit,
  voidCorners,
} from "@/components/gate/pixel/backdrops/temple-room"
import { bounds } from "@/components/gate/pixel/gfx/mesh"
import { project, resolveFrame } from "@/components/gate/pixel/gfx/render"
import { LOOP_SECONDS } from "@/components/gate/pixel/loop"
import { SWATCHES } from "@/components/gate/pixel/palette"

// One set of promises for every room the gate can open on. Whichever it is
// has to loop without a seam, keep its camera slow enough to read as a
// photograph, paint only in tones its own palette has, and stay inside the
// room it claims. Another room is one more entry in ROOMS.

const ROOMS: readonly Backdrop<never>[] = [TEMPLE as unknown as Backdrop<never>]

/**
 * Two states a whole loop apart. The loop second is recomputed by subtracting
 * 28, so it comes back a few units in the last place off; the seam is invisible
 * as long as nothing downstream has moved by more than that.
 */
function expectSameState(later: unknown, here: unknown, path = "state"): void {
  if (typeof here === "number") {
    expect(typeof later, path).toBe("number")
    expect(later as number, path).toBeCloseTo(here, 9)
    return
  }
  if (Array.isArray(here)) {
    expect(Array.isArray(later), path).toBe(true)
    const other = later as unknown[]
    expect(other.length, path).toBe(here.length)
    for (let i = 0; i < here.length; i++) expectSameState(other[i], here[i], `${path}[${i}]`)
    return
  }
  if (here !== null && typeof here === "object") {
    const mine = here as Record<string, unknown>
    const other = later as Record<string, unknown>
    expect(Object.keys(other).sort(), path).toEqual(Object.keys(mine).sort())
    for (const key of Object.keys(mine)) expectSameState(other[key], mine[key], `${path}.${key}`)
    return
  }
  expect(later, path).toBe(here)
}

/** A frame roughly like a desktop gate, for rooms that need one to build. */
function frameFor(room: Backdrop<never>) {
  const pose = room.cameraAt(0)
  return resolveFrame(
    { eye: pose.eye, target: pose.target, fov: room.fov, shiftX: 0.28, shiftY: 0 },
    480,
    300,
  )
}

for (const room of ROOMS) {
  describe(`the ${room.id}`, () => {
    const frame = frameFor(room)
    const state = room.stateAt(room.still) as BackdropState
    const meshes = room.build(state as never, frame)

    it("names itself and asks for a sane lens and still", () => {
      expect(room.id).toMatch(/^[a-z]+$/)
      expect(room.fov).toBeGreaterThan(30)
      expect(room.fov).toBeLessThan(70)
      expect(room.still).toBeGreaterThan(0)
      expect(room.still).toBeLessThan(LOOP_SECONDS)
      expect(room.edgeShade).toBeGreaterThanOrEqual(0)
      expect(room.edgeShade).toBeLessThan(1)
      expect(room.tones.length).toBeGreaterThan(10)
      for (const tone of room.tones) expect(tone in SWATCHES).toBe(true)
    })

    it("has a camera that closes on itself", () => {
      const start = room.cameraAt(0)
      const again = room.cameraAt(LOOP_SECONDS)
      for (let d = 0; d < 3; d++) {
        expect(again.eye[d] ?? 0).toBeCloseTo(start.eye[d] ?? 1, 9)
        expect(again.target[d] ?? 0).toBeCloseTo(start.target[d] ?? 1, 9)
      }
    })

    it("moves slowly enough to read as a still photograph", () => {
      const step = LOOP_SECONDS / 1500
      let fastest = 0
      for (let i = 0; i < 1500; i++) {
        const a = room.cameraAt(i * step).eye
        const b = room.cameraAt((i + 1) * step).eye
        fastest = Math.max(fastest, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / step)
      }
      // Under two centimetres a second.
      expect(fastest).toBeLessThan(0.02)
      for (let i = 0; i < 200; i++) {
        const pose = room.cameraAt((i / 200) * LOOP_SECONDS)
        for (const v of [...pose.eye, ...pose.target]) expect(Number.isFinite(v)).toBe(true)
      }
    })

    it("keeps a narrow layout looking the same way, from further off", () => {
      const pose = room.cameraAt(3)
      expect(room.forLayout(pose, 0)).toEqual(pose)
      const narrow = room.forLayout(pose, 1)
      expect(narrow.eye[1]).toBeGreaterThan(pose.eye[1])
      expect(narrow.eye[2]).toBeGreaterThan(pose.eye[2] + 0.5)
      expect(narrow.target[1]).toBeLessThan(narrow.eye[1])
      expect(narrow.target[2]).toBeLessThan(narrow.eye[2])
    })

    it("has a state that is periodic in the loop and finite throughout", () => {
      for (let i = 0; i < 160; i++) {
        const t = (i / 160) * LOOP_SECONDS + 0.017
        const here = room.stateAt(t) as Record<string, unknown>
        const later = room.stateAt(t + LOOP_SECONDS) as Record<string, unknown>
        expectSameState(later, here, `${room.id} at ${t.toFixed(3)}s`)
        for (const value of Object.values(here)) {
          if (typeof value === "number") expect(Number.isFinite(value)).toBe(true)
          else if (Array.isArray(value))
            for (const v of value) expect(Number.isFinite(v)).toBe(true)
        }
      }
      expect(Number.isInteger(state.grainFrame)).toBe(true)
    })

    it("is a roomful of triangles, not a handful and not a hundred thousand", () => {
      const tris = meshes.reduce((n, mesh) => n + mesh.tris.length, 0)
      expect(tris).toBeGreaterThan(600)
      expect(tris).toBeLessThan(6000)
    })

    it("paints only in tones it declared, and indexes only its own points", () => {
      const allowed = new Set<string>(room.tones)
      for (const mesh of meshes) {
        for (const tri of mesh.tris) {
          expect(tri.material.ramp.length).toBeGreaterThan(0)
          for (const tone of tri.material.ramp) expect(allowed.has(tone), tone).toBe(true)
          for (const index of [tri.a, tri.b, tri.c]) {
            expect(Number.isInteger(index)).toBe(true)
            expect(index).toBeGreaterThanOrEqual(0)
            expect(index).toBeLessThan(mesh.points.length)
          }
        }
        for (const p of mesh.points) for (const v of p) expect(Number.isFinite(v)).toBe(true)
      }
    })

    it("lights itself with at least one light and a sane spread", () => {
      const draw = room.lightsFor?.(state as never) ?? room.draw
      expect(draw.lights.length).toBeGreaterThan(0)
      for (const light of draw.lights) {
        expect(Math.hypot(...light.direction)).toBeCloseTo(1, 1)
        if (light.radius !== undefined) expect(light.radius).toBeGreaterThan(0)
      }
      expect(draw.spread ?? 1).toBeGreaterThan(0)
    })

    it("moves between one second and another, and comes back after a loop", () => {
      const later = room.build(room.stateAt(room.still + 5) as never, frame)
      expect(JSON.stringify(later)).not.toBe(JSON.stringify(meshes))
      const round = room.build(room.stateAt(room.still + LOOP_SECONDS) as never, frame)
      expect(JSON.stringify(round)).toBe(JSON.stringify(meshes))
    })

    it("keeps the fabric of the room still while its contents move", () => {
      const later = room.build(room.stateAt(room.still + 5) as never, frame)
      // The first mesh is everything that never changes; it is the same object.
      expect(later[0]).toBe(meshes[0])
    })
  })
}

describe("the temple", () => {
  const room = TEMPLE as unknown as Backdrop<never>
  const frame = frameFor(room)
  const state = TEMPLE.stateAt(TEMPLE.still)

  it("keeps everything inside the ruin and under its sky", () => {
    for (const mesh of TEMPLE.build(state, frame)) {
      const b = bounds(mesh)
      expect(b.min[0]).toBeGreaterThanOrEqual(TEMPLE_SCENE.ROOM.left - 30)
      expect(b.max[0]).toBeLessThanOrEqual(TEMPLE_SCENE.ROOM.right + 40)
      expect(b.min[1]).toBeGreaterThanOrEqual(-3.2)
      expect(b.max[1]).toBeLessThanOrEqual(TEMPLE_SCENE.ROOM.ceiling + 2)
      expect(b.min[2]).toBeGreaterThanOrEqual(TEMPLE_SCENE.ROOM.back - 0.5)
      expect(b.max[2]).toBeLessThanOrEqual(TEMPLE_SCENE.ROOM.front + 0.2)
    }
  })

  it("never lets the camera drift: the menu is in the door", () => {
    const a = TEMPLE.cameraAt(0)
    for (let i = 1; i < 50; i++) {
      const b = TEMPLE.cameraAt((i / 50) * LOOP_SECONDS)
      expect(b.eye).toEqual(a.eye)
      expect(b.target).toEqual(a.target)
    }
  })

  it("puts nothing between the lens and the dark in the door", () => {
    const corners = voidCorners(templeFit()).map((p) => project(frame, p))
    const left = Math.min(...corners.map((c) => c.x))
    const right = Math.max(...corners.map((c) => c.x))
    const top = Math.min(...corners.map((c) => c.y))
    const bottom = Math.max(...corners.map((c) => c.y))
    const depth = Math.min(...corners.map((c) => c.depth))
    for (const t of [0, 3.5, 9, 14, 21, 27.5]) {
      const meshes = TEMPLE.build(TEMPLE.stateAt(t), frame)
      // The room itself (first) surrounds the door; the void (second) is it.
      // Everything after — moon, ivy, fog, feathers — must stay out of it.
      for (const mesh of [meshes[0], ...meshes.slice(2)]) {
        if (!mesh) continue
        for (const p of mesh.points) {
          const s = project(frame, p)
          if (s.depth >= depth - 0.02) continue
          const inside = s.x > left && s.x < right && s.y > top && s.y < bottom
          expect(inside, `${p.join(",")} at ${t}s`).toBe(false)
        }
      }
    }
  })

  it("dims the moon under cloud and brings it back, and breathes in the ivy", () => {
    let low = 2
    let high = 0
    for (let i = 0; i < 560; i++) {
      const s = TEMPLE.stateAt((i / 560) * LOOP_SECONDS)
      low = Math.min(low, s.moon)
      high = Math.max(high, s.moon)
      expect(Math.abs(s.draught)).toBeLessThan(1.4)
    }
    expect(high).toBeCloseTo(1, 5)
    expect(low).toBeLessThan(0.75)
    expect(low).toBeGreaterThan(0.5)
  })

  it("kneels the angel on the floor beside the door, clear of it", () => {
    expect(TEMPLE_SCENE.ANGEL_AT[1]).toBe(TEMPLE_SCENE.FLOOR.top)
    expect(TEMPLE_SCENE.ANGEL_AT[0]).toBeGreaterThan(TEMPLE_SCENE.DOOR.width / 2 + 0.6)
    expect(TEMPLE_SCENE.COLUMN.x).toBeGreaterThan(TEMPLE_SCENE.DOOR.width / 2 + 0.2)
  })
})
