import { describe, expect, it } from "vitest"
import type { Backdrop, BackdropState } from "@/components/gate/pixel/backdrop"
import { ATELIER, MOTH_KEYS } from "@/components/gate/pixel/backdrops/atelier"
import {
  SCENE as ATELIER_SCENE,
  currentFit,
  glassCorners,
} from "@/components/gate/pixel/backdrops/atelier-room"
import { BAR } from "@/components/gate/pixel/backdrops/bar"
import { SCENE as BAR_SCENE } from "@/components/gate/pixel/backdrops/bar-room"
import { STUDIO } from "@/components/gate/pixel/backdrops/studio"
import {
  BRUSH_KEYS,
  CANVAS,
  PALETTE_AT,
  SCENE as STUDIO_SCENE,
} from "@/components/gate/pixel/backdrops/studio-room"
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

// Four rooms, one set of promises. Whichever the gate opens on has to loop
// without a seam, keep its camera slow enough to read as a photograph, paint
// only in tones its own palette has, and stay inside the room it claims.

const ROOMS: readonly Backdrop<never>[] = [
  BAR as unknown as Backdrop<never>,
  STUDIO as unknown as Backdrop<never>,
  ATELIER as unknown as Backdrop<never>,
  TEMPLE as unknown as Backdrop<never>,
]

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

describe("the bar", () => {
  it("stands the table under the lamp with the ashtray on it", () => {
    expect(BAR_SCENE.TABLE.top).toBeGreaterThan(0.6)
    expect(BAR_SCENE.TABLE.top).toBeLessThan(0.9)
    // The near edge is behind the lens, which is what puts the table under it.
    expect(BAR_SCENE.TABLE.front).toBeGreaterThan(0.8)
    expect(BAR_SCENE.ASHTRAY_AT[1]).toBe(BAR_SCENE.TABLE.top)
    expect(BAR_SCENE.EMBER_AT[1]).toBeGreaterThan(BAR_SCENE.TABLE.top)
  })

  it("keeps everything inside the bar", () => {
    const frame = frameFor(BAR as unknown as Backdrop<never>)
    for (const mesh of BAR.build(BAR.stateAt(BAR.still), frame)) {
      const b = bounds(mesh)
      expect(b.min[0]).toBeGreaterThanOrEqual(BAR_SCENE.ROOM.left - 0.2)
      expect(b.max[0]).toBeLessThanOrEqual(BAR_SCENE.ROOM.right + 0.2)
      expect(b.min[1]).toBeGreaterThanOrEqual(-0.2)
      expect(b.max[1]).toBeLessThanOrEqual(BAR_SCENE.ROOM.ceiling + 0.2)
    }
  })
})

describe("the studio", () => {
  it("keeps everything inside the bedroom", () => {
    const frame = frameFor(STUDIO as unknown as Backdrop<never>)
    for (const mesh of STUDIO.build(STUDIO.stateAt(STUDIO.still), frame)) {
      const b = bounds(mesh)
      expect(b.min[0]).toBeGreaterThanOrEqual(STUDIO_SCENE.ROOM.left - 0.2)
      expect(b.max[0]).toBeLessThanOrEqual(STUDIO_SCENE.ROOM.right + 0.2)
      expect(b.min[1]).toBeGreaterThanOrEqual(-0.2)
      expect(b.max[1]).toBeLessThanOrEqual(STUDIO_SCENE.ROOM.ceiling + 0.3)
      expect(b.min[2]).toBeGreaterThanOrEqual(STUDIO_SCENE.ROOM.back - 0.5)
      expect(b.max[2]).toBeLessThanOrEqual(STUDIO_SCENE.ROOM.front + 0.2)
    }
  })

  it("hangs the window above the bed and the lamp above the canvas", () => {
    expect(STUDIO_SCENE.WINDOW.y0).toBeGreaterThan(STUDIO_SCENE.BED.top)
    expect(STUDIO_SCENE.WINDOW.y1).toBeGreaterThan(STUDIO_SCENE.WINDOW.y0)
    expect(STUDIO_SCENE.LAMP_AT[1]).toBeGreaterThan(CANVAS.cy + CANVAS.h / 2)
    expect(STUDIO_SCENE.LAMP_AT[1]).toBeLessThan(STUDIO_SCENE.ROOM.ceiling)
    // The bed is on the side the menu covers; the working corner is not.
    expect(STUDIO_SCENE.BED.x1).toBeLessThan(CANVAS.cx)
  })

  it("swings the lamp without letting it leave the ceiling", () => {
    for (let i = 0; i < 200; i++) {
      const { lampAt, swing } = STUDIO.stateAt((i / 200) * LOOP_SECONDS)
      expect(Math.abs(swing)).toBeLessThan(0.1)
      // It hangs the same distance from the ceiling however far it has swung.
      const drop = STUDIO_SCENE.ROOM.ceiling - STUDIO_SCENE.LAMP_AT[1]
      const reach = Math.hypot(
        lampAt[0] - STUDIO_SCENE.LAMP_AT[0],
        STUDIO_SCENE.ROOM.ceiling - lampAt[1],
        lampAt[2] - STUDIO_SCENE.LAMP_AT[2],
      )
      expect(reach).toBeCloseTo(drop, 1)
      expect(lampAt[1]).toBeLessThan(STUDIO_SCENE.ROOM.ceiling)
      expect(lampAt[1]).toBeGreaterThan(CANVAS.cy)
    }
  })

  it("paints the canvas and reaches the palette, once each per loop", () => {
    let onCanvas = 0
    let atPalette = 0
    let strokes = 0
    let wasTouching = false
    for (let i = 0; i < 2800; i++) {
      const { brush, contact } = STUDIO.stateAt((i / 2800) * LOOP_SECONDS)
      const nearCanvas =
        Math.abs(brush[0] - CANVAS.cx) < CANVAS.w &&
        Math.abs(brush[1] - CANVAS.cy) < CANVAS.h &&
        Math.abs(brush[2] - CANVAS.z) < 0.2
      const nearPalette = Math.hypot(...brush.map((v, d) => v - (PALETTE_AT[d] ?? 0))) < 0.22
      if (nearCanvas) onCanvas += 1
      if (nearPalette) atPalette += 1
      const touching = contact > 0.6
      if (touching && !wasTouching) strokes += 1
      wasTouching = touching
      expect(contact).toBeGreaterThanOrEqual(0)
      expect(contact).toBeLessThanOrEqual(1)
    }
    // It spends most of the loop working and a moment loading paint.
    expect(onCanvas).toBeGreaterThan(1000)
    expect(atPalette).toBeGreaterThan(20)
    expect(strokes).toBeGreaterThanOrEqual(3)
    // And it only presses on the canvas when it is actually at the canvas.
    for (const key of BRUSH_KEYS) {
      const contact = key.values[3] ?? 0
      if (contact > 0.5) expect(Math.abs((key.values[2] ?? 0) - CANVAS.z)).toBeLessThan(0.12)
    }
  })
})

describe("the atelier", () => {
  const room = ATELIER as unknown as Backdrop<never>
  const frame = frameFor(room)
  const state = ATELIER.stateAt(ATELIER.still)

  it("keeps everything inside the fitting room", () => {
    for (const mesh of ATELIER.build(state, frame)) {
      const b = bounds(mesh)
      expect(b.min[0]).toBeGreaterThanOrEqual(ATELIER_SCENE.ROOM.left - 0.2)
      expect(b.max[0]).toBeLessThanOrEqual(ATELIER_SCENE.ROOM.right + 0.2)
      expect(b.min[1]).toBeGreaterThanOrEqual(-0.2)
      expect(b.max[1]).toBeLessThanOrEqual(ATELIER_SCENE.ROOM.ceiling + 0.2)
      expect(b.min[2]).toBeGreaterThanOrEqual(ATELIER_SCENE.ROOM.back - 0.5)
      expect(b.max[2]).toBeLessThanOrEqual(ATELIER_SCENE.ROOM.front + 0.2)
    }
  })

  it("never lets the camera drift: the menu is in the glass", () => {
    const a = ATELIER.cameraAt(0)
    for (let i = 1; i < 50; i++) {
      const b = ATELIER.cameraAt((i / 50) * LOOP_SECONDS)
      expect(b.eye).toEqual(a.eye)
      expect(b.target).toEqual(a.target)
    }
  })

  it("puts nothing between the lens and the glass", () => {
    // The glass rect on screen, and its depth; anything nearer that projects
    // inside it would cover the menu.
    const corners = glassCorners(currentFit()).map((p) => project(frame, p))
    const left = Math.min(...corners.map((c) => c.x))
    const right = Math.max(...corners.map((c) => c.x))
    const top = Math.min(...corners.map((c) => c.y))
    const bottom = Math.max(...corners.map((c) => c.y))
    const depth = Math.min(...corners.map((c) => c.depth))
    for (const t of [0, 4, 9.5, 13, 19.6, 25]) {
      const meshes = ATELIER.build(ATELIER.stateAt(t), frame)
      // The first mesh is the room itself, whose frame surrounds the glass;
      // the second is the glass. Everything after must stay out of the way.
      for (const mesh of meshes.slice(2)) {
        for (const p of mesh.points) {
          const s = project(frame, p)
          if (s.depth >= depth - 0.02) continue
          const inside = s.x > left && s.x < right && s.y > top && s.y < bottom
          expect(inside, `${p.join(",")} at ${t}s`).toBe(false)
        }
      }
    }
  })

  it("keeps the moth in the room, off the glass, and in the air", () => {
    const near = (a: readonly number[], b: readonly number[], r: number) =>
      Math.hypot((a[0] ?? 0) - (b[0] ?? 0), (a[1] ?? 0) - (b[1] ?? 0), (a[2] ?? 0) - (b[2] ?? 0)) <
      r
    let atCandle = 0
    let atSconce = 0
    for (let i = 0; i < 560; i++) {
      const { moth, wing } = ATELIER.stateAt((i / 560) * LOOP_SECONDS)
      // Right of the mirror's frame, above the table, below the beams.
      expect(moth[0], `moth at ${moth.join(",")}`).toBeGreaterThan(0.44)
      expect(moth[0]).toBeLessThan(ATELIER_SCENE.ROOM.right)
      expect(moth[1]).toBeGreaterThan(0.9)
      expect(moth[1]).toBeLessThan(ATELIER_SCENE.ROOM.ceiling - 0.2)
      expect(moth[2]).toBeGreaterThan(ATELIER_SCENE.ROOM.back)
      expect(moth[2]).toBeLessThan(0)
      expect(Math.abs(wing)).toBeLessThanOrEqual(1)
      if (near(moth, ATELIER_SCENE.CANDLE_AT, 0.45)) atCandle += 1
      if (near(moth, ATELIER_SCENE.SCONCE_AT, 0.45)) atSconce += 1
    }
    // It spends real time at both flames.
    expect(atCandle).toBeGreaterThan(80)
    expect(atSconce).toBeGreaterThan(40)
    for (const key of MOTH_KEYS) expect(key.values[3] ?? 0).toBeGreaterThan(0)
  })

  it("flickers, and strikes twice a loop", () => {
    let low = 2
    let high = 0
    let bolts = 0
    let struck = false
    for (let i = 0; i < 2800; i++) {
      const s = ATELIER.stateAt((i / 2800) * LOOP_SECONDS)
      low = Math.min(low, s.flame, s.sconce)
      high = Math.max(high, s.flame, s.sconce)
      expect(s.bolt).toBeGreaterThanOrEqual(0)
      expect(s.bolt).toBeLessThanOrEqual(1)
      const on = s.bolt > 0.9
      if (on && !struck) bolts += 1
      struck = on
    }
    expect(low).toBeGreaterThan(0.6)
    expect(high).toBeLessThanOrEqual(1)
    expect(bolts).toBeGreaterThanOrEqual(2)
    // Most of the loop is quiet.
    let quiet = 0
    for (let i = 0; i < 280; i++) if (ATELIER.stateAt(i / 10).bolt < 0.05) quiet += 1
    expect(quiet).toBeGreaterThan(240)
  })
})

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
