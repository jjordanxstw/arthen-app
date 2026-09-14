/**
 * The clothier's atelier, as geometry.
 *
 * A stone-floored fitting room at night. The cheval mirror the menu lives in
 * stands at the left of the frame; beside it a tall iron candle stand, then a
 * dress form in bone muslin with a length of cloth over its shoulder, a tall
 * arched window with rain on it and a curtain drawn half across, the cutting
 * table with a candle and the tools of the trade, a rail with a coat on it,
 * and a portrait nobody remembers the sitter of. Beams overhead, a worn rug
 * underfoot.
 *
 * World space: x right, y up with the floor at 0, z toward the viewer. The
 * mirror is built once per fit — its height follows the menu's, its foot
 * never moves — and the rest of the fabric of the room once ever; what moves
 * is rebuilt per frame: the flames, the moth, the rain, the lightning, the
 * glint across the glass, and whatever the draught catches.
 *
 * The clock, the camera and the lights that go with this room are its
 * neighbour, `atelier.ts`; this file is only its shape. The mirror's numbers
 * live here rather than there because the geometry needs them at load, and
 * the clock only at call time.
 */

import {
  ball,
  box,
  cylinder,
  gridQuad,
  type Mesh,
  mapPoints,
  merge,
  plane,
  quad,
  rotateY,
  rotateZ,
  translate,
  tube,
  type Vec3,
} from "../gfx/mesh"
import type { Frame, Material } from "../gfx/render"
import { hash2, range } from "../rng"
import type { AtelierState } from "./atelier"

// ── the mirror's numbers ────────────────────────────────────────────────

const DEG = Math.PI / 180

/**
 * The mirror's glass: where it stands, how wide it is, how high its bottom
 * edge sits, and how far its top leans back on the stand. The width is fixed
 * in metres and the foot never moves; the height follows the panel's shape,
 * so a taller menu gets a taller mirror and the stand stays the same stand.
 * The lean is what lets a camera slightly above the glass see it square-on.
 */
export const MIRROR = { cx: 0, z: -1.0, foot: 0.42, width: 0.72, lean: 8 * DEG } as const

/** The glass's normal: it faces the viewer, leaning back off vertical. */
export const MIRROR_NORMAL: Vec3 = [0, Math.sin(MIRROR.lean), Math.cos(MIRROR.lean)]

/** The glass's own axes: across, and up its face. */
const ACROSS: Vec3 = [1, 0, 0]
const UP: Vec3 = [0, Math.cos(MIRROR.lean), -Math.sin(MIRROR.lean)]

/** What the mirror was last fitted to, metres. */
export interface MirrorFit {
  readonly width: number
  readonly height: number
}

/** A desktop gate's fit, so the room stands up before any panel is measured. */
export const NOMINAL_FIT: MirrorFit = { width: MIRROR.width, height: MIRROR.width * 1.5 }

let fit: MirrorFit = NOMINAL_FIT

export function currentFit(): MirrorFit {
  return fit
}

/** Refit the mirror; the static room is rebuilt on the next frame if it changed. */
export function setFit(next: MirrorFit): MirrorFit {
  if (Math.abs(next.width - fit.width) > 1e-9 || Math.abs(next.height - fit.height) > 1e-9) {
    fit = next
  }
  return fit
}

/** Where the glass's centre is for a fit: the foot stays put, the top rises. */
export function glassCentre(of: MirrorFit): Vec3 {
  // The glass is tilted, so its centre sits `UP · h/2` above its foot.
  return [
    MIRROR.cx + UP[0] * (of.height / 2),
    MIRROR.foot + UP[1] * (of.height / 2),
    MIRROR.z + UP[2] * (of.height / 2),
  ]
}

/** A point given across the glass, up it from its centre, and out of it. */
function onGlass(of: MirrorFit, u: number, v: number, w: number): Vec3 {
  const c = glassCentre(of)
  return [
    c[0] + ACROSS[0] * u + UP[0] * v + MIRROR_NORMAL[0] * w,
    c[1] + ACROSS[1] * u + UP[1] * v + MIRROR_NORMAL[1] * w,
    c[2] + ACROSS[2] * u + UP[2] * v + MIRROR_NORMAL[2] * w,
  ]
}

/** The four corners of the glass for a fit — what the anchor promises to land. */
export function glassCorners(of: MirrorFit): readonly [Vec3, Vec3, Vec3, Vec3] {
  const hw = of.width / 2
  const hh = of.height / 2
  return [
    onGlass(of, -hw, -hh, 0),
    onGlass(of, hw, -hh, 0),
    onGlass(of, hw, hh, 0),
    onGlass(of, -hw, hh, 0),
  ]
}

// ── materials ───────────────────────────────────────────────────────────

/** Lime-washed stone, laid in courses that only just show. */
const WALL: Material = {
  ramp: ["g0", "g1", "g2", "g3", "g4", "g5"],
  ambient: 0.05,
  spread: 0.95,
  texture: (u, v) => {
    const course = Math.floor(v * 9)
    const across = u * 9 + (course % 2) * 0.5
    const joint = Math.abs((across % 1) - 0.5) > 0.47 || Math.abs(((v * 9) % 1) - 0.5) > 0.44
    if (joint) return -0.7
    return hash2(Math.floor(across), course) * 0.7 - 0.35
  },
}
const FLAGSTONE: Material = {
  ramp: ["g0", "g1", "g2", "g3", "g4"],
  ambient: 0.03,
  spread: 0.45,
  // uv runs in metres on a plane, so a stone is half a metre whatever the cut.
  texture: (u, v) => {
    const s = 0.5
    const fu = (((u / s) % 1) + 1) % 1
    const fv = (((v / s) % 1) + 1) % 1
    if (Math.min(fu, 1 - fu, fv, 1 - fv) < 0.06) return -1.3
    return hash2(Math.floor(u / s), Math.floor(v / s)) * 0.9 - 0.45
  },
}
const CEILING_STONE: Material = {
  ramp: ["g0", "g1", "g2"],
  ambient: 0.1,
  spread: 0.3,
  doubleSided: true,
}
const WALNUT: Material = { ramp: ["n0", "n1", "n2", "n3", "n4", "n5"], ambient: 0.1, spread: 0.5 }
const DARK_WALNUT: Material = { ramp: ["n0", "n1", "n2", "n3"], ambient: 0.12, spread: 0.5 }
const PEWTER: Material = { ramp: ["g2", "g3", "g4", "g5", "g6", "g7"], ambient: 0.12, spread: 0.7 }
const IRON: Material = { ramp: ["d0", "d1", "d2", "d3", "d4"], ambient: 0.16, spread: 0.6 }
/** Bone muslin; where a flame reaches it, it goes to cream rather than white. */
const MUSLIN: Material = {
  ramp: ["c0", "c1", "c2", "c3", "c4", "a7"],
  ambient: 0.1,
  spread: 0.55,
}
const LINEN: Material = {
  ramp: ["l0", "l1", "l2", "c1", "c2", "c3"],
  ambient: 0.1,
  spread: 0.55,
  doubleSided: true,
}
const DARK_CLOTH: Material = {
  ramp: ["d1", "l0", "l1", "l2", "l3"],
  ambient: 0.14,
  spread: 0.7,
  doubleSided: true,
}
const CURTAIN: Material = {
  ramp: ["g0", "g1", "g2", "g3", "l2", "l3"],
  ambient: 0.08,
  spread: 0.6,
  doubleSided: true,
  // Folds, hanging.
  texture: (u, _v) => (Math.sin(u * 44) > 0.55 ? -0.9 : 0),
}
const WAX: Material = { ramp: ["c2", "c3", "c4", "c5", "c6"], ambient: 0.3, spread: 0.6 }
const FLAME: Material = {
  ramp: ["e1", "a4", "a6", "a7"],
  emissive: true,
  doubleSided: true,
  cutout: (u, v) => Math.abs(u - 0.5) > 0.5 * (1 - v) * Math.min(1, v * 4 + 0.1),
  paint: (u, v) => {
    const core = Math.hypot((u - 0.5) * 2, (v - 0.32) * 1.3)
    return core < 0.22 ? 3 : core < 0.48 ? 2 : v > 0.7 ? 0 : 1
  },
}
const GLOW: Material = {
  ramp: ["a0", "a1"],
  emissive: true,
  doubleSided: true,
  stipple: 0.14,
  cutout: (u, v) => Math.hypot(u - 0.5, v - 0.5) > 0.5,
}
const MOTH: Material = {
  ramp: ["c1", "c2", "c3"],
  ambient: 0.5,
  spread: 0.6,
  doubleSided: true,
  cutout: (u, v) => Math.hypot(u - 0.5, (v - 0.5) * 1.6) > 0.5,
}

// ── the room ────────────────────────────────────────────────────────────

const ROOM = { left: -1.6, right: 3.8, back: -3.3, front: 3.0, ceiling: 2.5 } as const

/** The arched window in the back wall: the rectangle, and the arch on top. */
const WINDOW = { x0: 1.25, x1: 2.05, y0: 0.78, y1: 1.9, arch: 0.36 } as const

/** The table candle's flame, the candle stand's flame, and the window's centre. */
export const CANDLE_AT: Vec3 = [2.15, 1.08, -1.2]
export const SCONCE_AT: Vec3 = [0.58, 1.55, -1.4]
export const WINDOW_AT: Vec3 = [(WINDOW.x0 + WINDOW.x1) / 2, 1.5, ROOM.back]

const TABLE = { x0: 1.55, x1: 2.75, z0: -1.75, z1: -0.95, top: 0.83 } as const
const FORM_AT: Vec3 = [1.08, 0, -1.7]
const RAIL = { x0: 3.12, x1: 3.58, z: -2.7, top: 1.78 } as const

function walls(): Mesh {
  const floor = plane([ROOM.left, ROOM.back], [ROOM.right, ROOM.front], 0, [12, 12], FLAGSTONE)
  const back = (x0: number, y0: number, x1: number, y1: number) =>
    gridQuad(
      [x0, y0, ROOM.back],
      [x1, y0, ROOM.back],
      [x1, y1, ROOM.back],
      [x0, y1, ROOM.back],
      [Math.max(1, Math.round((x1 - x0) * 2.4)), Math.max(1, Math.round((y1 - y0) * 2.4))],
      WALL,
    )
  // The wall over the window is one piece with the arch cut out of it.
  const overArch = gridQuad(
    [WINDOW.x0, WINDOW.y1, ROOM.back],
    [WINDOW.x1, WINDOW.y1, ROOM.back],
    [WINDOW.x1, ROOM.ceiling, ROOM.back],
    [WINDOW.x0, ROOM.ceiling, ROOM.back],
    [2, 2],
    {
      ...WALL,
      cutout: (u, v) =>
        Math.hypot((u - 0.5) * (WINDOW.x1 - WINDOW.x0), v * (ROOM.ceiling - WINDOW.y1)) <
        WINDOW.arch,
    },
  )
  const backWall = merge(
    back(ROOM.left, 0, WINDOW.x0, ROOM.ceiling),
    back(WINDOW.x1, 0, ROOM.right, ROOM.ceiling),
    back(WINDOW.x0, 0, WINDOW.x1, WINDOW.y0),
    overArch,
  )
  const rightWall = gridQuad(
    [ROOM.right, 0, ROOM.back],
    [ROOM.right, 0, ROOM.front],
    [ROOM.right, ROOM.ceiling, ROOM.front],
    [ROOM.right, ROOM.ceiling, ROOM.back],
    [12, 6],
    WALL,
  )
  const leftWall = gridQuad(
    [ROOM.left, 0, ROOM.front],
    [ROOM.left, 0, ROOM.back],
    [ROOM.left, ROOM.ceiling, ROOM.back],
    [ROOM.left, ROOM.ceiling, ROOM.front],
    [12, 6],
    WALL,
  )
  const ceiling = plane(
    [ROOM.left, ROOM.back],
    [ROOM.right, ROOM.front],
    ROOM.ceiling,
    [5, 5],
    CEILING_STONE,
  )
  // Beams, running away from the lens.
  const beams: Mesh[] = []
  for (const x of [-0.9, 0.5, 1.9, 3.3]) {
    beams.push(
      box(
        [x - 0.09, ROOM.ceiling - 0.2, ROOM.back],
        [x + 0.09, ROOM.ceiling, ROOM.front],
        DARK_WALNUT,
      ),
    )
  }
  const skirting = merge(
    box([ROOM.left, 0, ROOM.back], [ROOM.right, 0.12, ROOM.back + 0.04], PEWTER),
    box([ROOM.right - 0.04, 0, ROOM.back], [ROOM.right, 0.12, ROOM.front], PEWTER),
  )
  return merge(floor, backWall, rightWall, leftWall, ceiling, ...beams, skirting)
}

/** The window's stone and iron: the reveal, the sill, the bars. Night is separate. */
function windowFrame(): Mesh {
  const { x0, x1, y0, y1 } = WINDOW
  const bar = (a: number, b: number, c: number, d: number) =>
    box([a, b, ROOM.back - 0.03], [c, d, ROOM.back + 0.03], IRON)
  const sill = box([x0 - 0.12, y0 - 0.1, ROOM.back], [x1 + 0.12, y0, ROOM.back + 0.18], PEWTER)
  const jambs = merge(
    box([x0 - 0.05, y0, ROOM.back - 0.02], [x0, y1, ROOM.back + 0.08], PEWTER),
    box([x1, y0, ROOM.back - 0.02], [x1 + 0.05, y1, ROOM.back + 0.08], PEWTER),
  )
  return merge(
    sill,
    jambs,
    bar((x0 + x1) / 2 - 0.02, y0, (x0 + x1) / 2 + 0.02, y1 + WINDOW.arch - 0.02),
    bar(x0, 1.38, x1, 1.42),
    bar(x0, y1 - 0.02, x1, y1 + 0.02),
  )
}

/** What is beyond the glass: nothing, until the sky splits. */
function night(state: AtelierState): Mesh {
  const { x0, x1, y0 } = WINDOW
  const top = WINDOW.y1 + WINDOW.arch
  const bolt = state.bolt
  const sky: Material = {
    ramp: ["d0", "g0", "g1", "g2", "g4", "c3", "c6"],
    emissive: true,
    paint: (u, v) => {
      if (bolt > 0.35) {
        // A fork down the pane, and the sky behind it lit from within.
        const fork = 0.58 + 0.1 * Math.sin(v * 17) + 0.05 * Math.sin(v * 41 + 1.3)
        if (bolt > 0.6 && Math.abs(u - fork) < 0.014 && v > 0.15) return 6
        return bolt > 0.7 ? 5 : 4
      }
      // A faint haze low in the sky, and nothing else.
      if (v < 0.24) return 2
      if (v < 0.34 && hash2(Math.floor(u * 40), Math.floor(v * 60)) > 0.55) return 2
      return 1
    },
  }
  const z = ROOM.back - 0.3
  const behind = quad([x0, y0, z], [x1, y0, z], [x1, top, z], [x0, top, z], sky)
  const pane = quad(
    [x0, y0, ROOM.back - 0.01],
    [x1, y0, ROOM.back - 0.01],
    [x1, top, ROOM.back - 0.01],
    [x0, top, ROOM.back - 0.01],
    { ramp: ["g1", "g2", "g3"], ambient: 0.45, spread: 0.5, stipple: 0.3, doubleSided: true },
  )
  return merge(behind, pane)
}

/** Rain on the outside of the glass: streaks, and drops that bead and run. */
function rain(state: AtelierState): Mesh {
  const z = ROOM.back - 0.04
  const parts: Mesh[] = []
  const lit = state.bolt > 0.4
  const drop: Material = {
    ramp: ["g3", "g5", "g7", "c5"],
    emissive: true,
    paint: () => (lit ? 3 : 1),
  }
  const streak: Material = {
    ramp: ["g2", "g4", "g6", "c4"],
    emissive: true,
    stipple: 0.6,
    paint: () => (lit ? 3 : 1),
  }
  const top = WINDOW.y1 + WINDOW.arch - 0.08
  for (let i = 0; i < 30; i++) {
    // A whole number of falls per loop is what makes the rain seamless.
    const falls = 3 + Math.floor(hash2(i, 1) * 3)
    const u = (state.phase * falls + hash2(i, 2)) % 1
    const x = range(i, 3, WINDOW.x0 + 0.05, WINDOW.x1 - 0.05)
    const y = top - u * (top - WINDOW.y0 - 0.04)
    const length = range(i, 4, 0.05, 0.16) * (0.4 + u)
    const w = i % 5 === 0 ? 0.012 : 0.008
    parts.push(quad([x, y, z], [x + w, y, z], [x + w, y + length, z], [x, y + length, z], streak))
    parts.push(
      quad(
        [x - 0.004, y - 0.012, z],
        [x + w + 0.004, y - 0.012, z],
        [x + w + 0.004, y, z],
        [x - 0.004, y, z],
        drop,
      ),
    )
  }
  for (let i = 0; i < 22; i++) {
    const x = range(i, 11, WINDOW.x0 + 0.04, WINDOW.x1 - 0.04)
    const y = range(i, 12, WINDOW.y0 + 0.05, WINDOW.y1 - 0.05)
    const r = range(i, 13, 0.006, 0.013)
    parts.push(
      quad([x - r, y - r, z], [x + r, y - r, z], [x + r, y + r, z], [x - r, y + r, z], drop),
    )
  }
  return merge(...parts)
}

/** A curtain drawn half across the window, breathing with the draught. */
function curtain(state: AtelierState): Mesh {
  const x0 = 0.92
  const x1 = 1.36
  const z = ROOM.back + 0.14
  const top = WINDOW.y1 + WINDOW.arch + 0.08
  const hung = gridQuad([x0, 0.2, z], [x1, 0.2, z], [x1, top, z], [x0, top, z], [4, 12], CURTAIN)
  const rod = box([x0 - 0.1, top, z - 0.02], [WINDOW.x1 + 0.2, top + 0.04, z + 0.02], IRON)
  const sway = 0.035 * state.draught
  return merge(
    mapPoints(hung, ([x, y, pz]) => [
      x + sway * (top - y) * 0.3 * Math.sin(y * 4.1),
      y,
      pz + sway * (top - y) * Math.sin(y * 3.3 + 0.6),
    ]),
    rod,
  )
}

// ── the mirror ──────────────────────────────────────────────────────────

/** How thick the frame is round the glass, and how far it stands proud. */
const FRAME = { band: 0.055, lip: 0.016, depth: 0.03, proud: 0.034, crest: 0.24 } as const

/** The frame, its crest, and the stand it swings in — everything but the glass. */
function mirrorBody(of: MirrorFit): Mesh {
  const hw = of.width / 2
  const hh = of.height / 2
  const b = FRAME.band
  const centre = glassCentre(of)
  const local = (mesh: Mesh) => mapPoints(mesh, ([u, v, w]) => onGlass(of, u, v, w))
  // Four bands of walnut round the glass, and a pewter lip just inside them.
  const band = (u0: number, v0: number, u1: number, v1: number) =>
    box([u0, v0, -FRAME.depth], [u1, v1, FRAME.proud], WALNUT)
  const lip = (u0: number, v0: number, u1: number, v1: number) =>
    box([u0, v0, -0.002], [u1, v1, FRAME.lip], PEWTER)
  const frame = local(
    merge(
      band(-hw - b, -hh - b, hw + b, -hh),
      band(-hw - b, hh, hw + b, hh + b),
      band(-hw - b, -hh, -hw, hh),
      band(hw, -hh, hw + b, hh),
      lip(-hw, -hh, hw, -hh + FRAME.lip),
      lip(-hw, hh - FRAME.lip, hw, hh),
      lip(-hw, -hh, -hw + FRAME.lip, hh),
      lip(hw - FRAME.lip, -hh, hw, hh),
    ),
  )
  // A gothic crest over the top: an ogee cut from a slab, with a finial.
  const crestMaterial: Material = {
    ...WALNUT,
    doubleSided: true,
    // Carved: ridges following the arch, and a darker ground between them.
    texture: (u, v) => {
      const x = Math.abs(u - 0.5) * 2
      const ring = Math.sin((v + 0.3 * x * x) * 34)
      return ring > 0.6 ? 0.9 : ring < -0.6 ? -1.1 : 0
    },
    cutout: (u, v) => {
      const x = Math.abs(u - 0.5) * 2
      const top = 1 - 0.55 * x * x - 0.45 * x ** 6
      return v > top || (v > 0.72 && x > 0.85)
    },
  }
  const crest = local(
    merge(
      quad(
        [-hw - b, hh + b, 0.004],
        [hw + b, hh + b, 0.004],
        [hw + b, hh + b + FRAME.crest, 0.004],
        [-hw - b, hh + b + FRAME.crest, 0.004],
        crestMaterial,
      ),
      // The finial and the two knobs.
      translate(ball(0.02, 3, 6, PEWTER), [0, hh + b + FRAME.crest + 0.01, 0.004]),
      translate(ball(0.014, 3, 6, PEWTER), [-hw - b + 0.02, hh + b + 0.05, 0.02]),
      translate(ball(0.014, 3, 6, PEWTER), [hw + b - 0.02, hh + b + 0.05, 0.02]),
      // A small apron under the bottom band.
      quad(
        [-hw * 0.7, -hh - b - 0.07, 0.004],
        [hw * 0.7, -hh - b - 0.07, 0.004],
        [hw * 0.7, -hh - b, 0.004],
        [-hw * 0.7, -hh - b, 0.004],
        {
          ...WALNUT,
          doubleSided: true,
          cutout: (u, v) => v < 1 - Math.sin(Math.PI * u) * 0.9,
        },
      ),
    ),
  )
  // The stand: two uprights pivoting the frame at its middle, feet fore and aft.
  const ux = hw + b + 0.03
  const pivotY = centre[1]
  const pivotZ = centre[2]
  const upright = (x: number) =>
    merge(
      box([x - 0.028, 0.03, pivotZ - 0.028], [x + 0.028, pivotY + 0.16, pivotZ + 0.028], WALNUT),
      translate(ball(0.03, 3, 6, PEWTER), [x, pivotY + 0.18, pivotZ]),
      // The pivot: a pewter knob on the frame's side.
      translate(rotateZ(cylinder(0.024, 0, 0.05, 6, PEWTER), x > 0 ? -Math.PI / 2 : Math.PI / 2), [
        x - Math.sign(x) * 0.03,
        pivotY,
        pivotZ,
      ]),
      box([x - 0.03, 0, pivotZ - 0.32], [x + 0.03, 0.05, pivotZ + 0.32], DARK_WALNUT),
      box([x - 0.035, 0.05, pivotZ - 0.32], [x + 0.035, 0.09, pivotZ - 0.26], WALNUT),
      box([x - 0.035, 0.05, pivotZ + 0.26], [x + 0.035, 0.09, pivotZ + 0.32], WALNUT),
    )
  const stretcher = box([-ux, 0.12, pivotZ - 0.02], [ux, 0.17, pivotZ + 0.02], WALNUT)
  return merge(frame, crest, upright(-ux), upright(ux), stretcher)
}

/** No pixel of the glass under the menu goes above this step of its ramp. */
export const GLASS_MAX_STEP = 1.4

/**
 * The glass itself: near-black with a soft fall-off toward the frame, a slow
 * glint crossing it, and the table candle's flame reflected small on the
 * right. It is what the menu is read against, so nothing here is allowed
 * above the second step but the glint's edge and the reflection, and those
 * are a few pixels.
 */
export function glassMaterial(state: AtelierState): Material {
  const glint = state.glint * 1.7 - 0.35
  const flame = state.flame
  return {
    ramp: ["d0", "d1", "d2", "d3", "a2", "a4"],
    emissive: true,
    paint: (u, v) => {
      const flameHere = Math.hypot((u - 0.86) * 1.15, (v - 0.44) * 0.62)
      if (flameHere < 0.009 * flame) return 5
      if (flameHere < 0.018 * flame && hash2(Math.floor(u * 300), Math.floor(v * 400)) > 0.5) {
        return 4
      }
      const k = u * 0.62 + v * 0.38
      const dk = Math.abs(k - glint)
      if (dk < 0.006) return 2
      if (dk < 0.022 && hash2(Math.floor(u * 200), Math.floor(v * 300)) > 0.6) return 1.6
      // Old silver: a little lighter in the middle, dark at the edge, as a
      // fraction of a step so the dither turns it into a stipple.
      const r = Math.hypot((u - 0.5) * 1.6, (v - 0.5) * 1.3)
      return Math.min(GLASS_MAX_STEP, Math.max(0, 0.2 + 0.95 * (1 - r * r)))
    },
  }
}

function glass(of: MirrorFit, state: AtelierState): Mesh {
  const [p0, p1, p2, p3] = glassCorners(of)
  return quad(p0, p1, p2, p3, glassMaterial(state))
}

// ── what stands about the room ──────────────────────────────────────────

/** A tall iron candle stand beside the mirror, with a candle burning on it. */
function candleStand(): Mesh {
  const [x, , z] = SCONCE_AT
  const base = tube(
    [
      { y: 0, radius: 0.15 },
      { y: 0.025, radius: 0.13 },
      { y: 0.06, radius: 0.04 },
    ],
    8,
    IRON,
  )
  const stem = cylinder(0.012, 0.06, 1.28, 6, IRON)
  const knops = merge(
    translate(ball(0.026, 3, 6, IRON), [0, 0.5, 0]),
    translate(ball(0.026, 3, 6, IRON), [0, 0.95, 0]),
  )
  const pan = tube(
    [
      { y: 1.28, radius: 0.03 },
      { y: 1.3, radius: 0.075 },
      { y: 1.32, radius: 0.07 },
    ],
    8,
    IRON,
  )
  const candle = cylinder(0.026, 1.3, SCONCE_AT[1] - 0.035, 7, WAX)
  return translate(merge(base, stem, knops, pan, candle), [x, 0, z])
}

/** The cutting table: walnut, with the trade's tools and a candle on it. */
function table(): Mesh {
  const top = box([TABLE.x0, TABLE.top - 0.05, TABLE.z0], [TABLE.x1, TABLE.top, TABLE.z1], WALNUT)
  const apron = box(
    [TABLE.x0 + 0.04, TABLE.top - 0.15, TABLE.z0 + 0.04],
    [TABLE.x1 - 0.04, TABLE.top - 0.05, TABLE.z1 - 0.04],
    DARK_WALNUT,
  )
  const leg = (x: number, z: number) =>
    box([x - 0.04, 0, z - 0.04], [x + 0.04, TABLE.top - 0.05, z + 0.04], DARK_WALNUT)
  const legs = merge(
    leg(TABLE.x0 + 0.08, TABLE.z0 + 0.08),
    leg(TABLE.x1 - 0.08, TABLE.z0 + 0.08),
    leg(TABLE.x0 + 0.08, TABLE.z1 - 0.08),
    leg(TABLE.x1 - 0.08, TABLE.z1 - 0.08),
  )
  // A bolt of muslin lying along the far end, rolled on a walnut core.
  const bolt = translate(
    rotateZ(cylinder(0.075, 0, 0.42, 9, MUSLIN, { capBottom: MUSLIN }), -Math.PI / 2),
    [TABLE.x1 - 0.46, TABLE.top + 0.075, TABLE.z0 + 0.22],
  )
  const boltCore = translate(
    rotateZ(cylinder(0.03, -0.03, 0.45, 6, WALNUT, { capBottom: WALNUT }), -Math.PI / 2),
    [TABLE.x1 - 0.46, TABLE.top + 0.075, TABLE.z0 + 0.22],
  )
  // Shears, open, on a folded length of cloth.
  const cloth = box([1.62, TABLE.top, -1.62], [2.02, TABLE.top + 0.025, -1.2], LINEN)
  const blade = (angle: number) =>
    translate(rotateY(box([-0.012, 0, -0.14], [0.012, 0.006, 0.09], PEWTER), angle), [
      1.86,
      TABLE.top + 0.025,
      -1.36,
    ])
  const shears = merge(
    blade(0.55),
    blade(0.9),
    translate(ball(0.011, 2, 6, IRON), [1.86, TABLE.top + 0.03, -1.36]),
  )
  // Spools, a pincushion, a coiled tape.
  const spool = (x: number, z: number, m: Material) =>
    translate(
      merge(
        cylinder(0.02, 0, 0.05, 7, m),
        cylinder(0.026, 0, 0.006, 7, WALNUT),
        cylinder(0.026, 0.044, 0.05, 7, WALNUT),
      ),
      [x, TABLE.top, z],
    )
  const spools = merge(
    spool(2.4, -1.05, { ramp: ["c2", "c3", "c4", "c5"], ambient: 0.3, spread: 0.6 }),
    spool(2.47, -1.12, { ramp: ["l1", "l2", "l3", "l4"], ambient: 0.3, spread: 0.6 }),
    spool(2.36, -1.15, { ramp: ["d1", "d2", "d3"], ambient: 0.3, spread: 0.6 }),
  )
  const pincushion = translate(
    ball(0.042, 4, 8, { ramp: ["l0", "l1", "l2", "l3"], ambient: 0.28, spread: 0.7 }),
    [2.6, TABLE.top + 0.03, -1.3],
  )
  const tape = translate(
    tube(
      [
        { y: 0, radius: 0.045 },
        { y: 0.016, radius: 0.045 },
      ],
      10,
      { ramp: ["c1", "c2", "c3", "c4"], ambient: 0.3, spread: 0.6 },
      { capBottom: false },
    ),
    [1.7, TABLE.top, -1.05],
  )
  // Chalk, and a folded pattern paper.
  const chalk = translate(rotateY(box([-0.03, 0, -0.012], [0.03, 0.01, 0.012], WAX), 0.4), [
    2.1,
    TABLE.top,
    -1.02,
  ])
  const paper = translate(
    rotateY(box([-0.11, 0, -0.08], [0.11, 0.004, 0.08], { ...WAX, ambient: 0.22 }), -0.25),
    [2.28, TABLE.top, -1.5],
  )
  // The candle in its pewter holder.
  const holder = translate(
    tube(
      [
        { y: 0, radius: 0.06 },
        { y: 0.012, radius: 0.05 },
        { y: 0.03, radius: 0.028 },
        { y: 0.07, radius: 0.032 },
      ],
      8,
      PEWTER,
    ),
    [CANDLE_AT[0], TABLE.top, CANDLE_AT[2]],
  )
  const candle = translate(cylinder(0.023, 0.07, CANDLE_AT[1] - TABLE.top - 0.03, 7, WAX), [
    CANDLE_AT[0],
    TABLE.top,
    CANDLE_AT[2],
  ])
  return merge(
    top,
    apron,
    legs,
    bolt,
    boltCore,
    cloth,
    shears,
    spools,
    pincushion,
    tape,
    chalk,
    paper,
    holder,
    candle,
  )
}

/** The dress form: an iron stand, a padded torso in muslin, a pewter neck. */
function dressForm(): Mesh {
  const [x, , z] = FORM_AT
  const foot = (angle: number) => rotateY(box([-0.018, 0, 0], [0.018, 0.03, 0.3], IRON), angle)
  const base = merge(
    foot(0.3),
    foot(0.3 + (Math.PI * 2) / 3),
    foot(0.3 + (Math.PI * 4) / 3),
    cylinder(0.04, 0, 0.05, 7, IRON),
  )
  const pole = cylinder(0.014, 0.05, 0.92, 6, IRON)
  const torso = tube(
    [
      { y: 0.9, radius: 0.175 },
      { y: 1.02, radius: 0.165 },
      { y: 1.16, radius: 0.135 },
      { y: 1.3, radius: 0.16 },
      { y: 1.38, radius: 0.175 },
      { y: 1.48, radius: 0.15 },
      { y: 1.55, radius: 0.085 },
      { y: 1.58, radius: 0.045 },
    ],
    10,
    MUSLIN,
    { capBottom: MUSLIN, capTop: PEWTER },
  )
  const neck = merge(
    cylinder(0.03, 1.58, 1.64, 7, PEWTER),
    translate(ball(0.024, 3, 7, PEWTER), [0, 1.66, 0]),
  )
  return translate(merge(base, pole, torso, neck), [x, 0, z])
}

/** A length of cloth over the form's shoulder, falling to the floor; the draught lifts its hem. */
function drape(state: AtelierState): Mesh {
  const [x, , z] = FORM_AT
  const top = 1.56
  const hung = gridQuad(
    [x - 0.1, 0.18, z + 0.16],
    [x + 0.34, 0.18, z + 0.2],
    [x + 0.16, top, z + 0.1],
    [x - 0.02, top, z + 0.06],
    [5, 10],
    LINEN,
  )
  const lift = 0.02 * state.draught
  return mapPoints(hung, ([px, py, pz]) => {
    const fall = (top - py) / (top - 0.18)
    return [
      px + 0.012 * Math.sin(py * 9.1) * fall,
      py,
      pz + 0.03 * Math.sin(py * 5.3 + 1.1) * fall + lift * fall * fall,
    ]
  })
}

/** The rail's iron: two uprights on feet, a bar, two hooks. */
function railIron(): Mesh {
  const post = (x: number) =>
    merge(
      translate(cylinder(0.014, 0, RAIL.top, 6, IRON), [x, 0, RAIL.z]),
      box([x - 0.16, 0, RAIL.z - 0.02], [x + 0.16, 0.025, RAIL.z + 0.02], IRON),
    )
  const bar = translate(
    rotateZ(cylinder(0.012, 0, RAIL.x1 - RAIL.x0 + 0.1, 6, IRON), -Math.PI / 2),
    [RAIL.x0 - 0.05, RAIL.top, RAIL.z],
  )
  const hook = (x: number) =>
    box([x - 0.006, RAIL.top - 0.09, RAIL.z - 0.006], [x + 0.006, RAIL.top, RAIL.z + 0.006], IRON)
  return merge(post(RAIL.x0), post(RAIL.x1), bar, hook(RAIL.x0 + 0.14), hook(RAIL.x1 - 0.12))
}

/** What hangs on the rail: a dark coat and a shirt, stirring in the draught. */
function railCloth(state: AtelierState): Mesh {
  const garment = (x: number, w: number, hem: number, material: Material, phase: number) => {
    const y1 = RAIL.top - 0.09
    const cloth = gridQuad(
      [x - w / 2, hem, RAIL.z + 0.05],
      [x + w / 2, hem, RAIL.z + 0.05],
      [x + w * 0.42, y1, RAIL.z + 0.02],
      [x - w * 0.42, y1, RAIL.z + 0.02],
      [4, 8],
      material,
    )
    const sway = 0.018 * state.draught
    return mapPoints(cloth, ([px, py, pz]) => {
      const fall = (y1 - py) / (y1 - hem)
      return [
        px + 0.01 * Math.sin(py * 11 + phase) * fall,
        py,
        pz + 0.02 * Math.sin(py * 6.7 + phase) * fall + sway * fall,
      ]
    })
  }
  return merge(
    garment(RAIL.x0 + 0.14, 0.4, 0.55, DARK_CLOTH, 0.4),
    garment(RAIL.x1 - 0.12, 0.3, 1.0, LINEN, 2.2),
  )
}

/** A portrait on the back wall, its sitter gone to a silhouette. */
function portrait(): Mesh {
  const x = 2.72
  const y = 1.7
  const w = 0.3
  const h = 0.38
  const frame = box(
    [x - w / 2 - 0.02, y - h / 2 - 0.02, ROOM.back],
    [x + w / 2 + 0.02, y + h / 2 + 0.02, ROOM.back + 0.025],
    WALNUT,
  )
  const picture: Material = {
    ramp: ["d0", "g1", "g2", "g3", "g4"],
    ambient: 0.3,
    spread: 0.5,
    paint: (u, v) => {
      const oval = Math.hypot((u - 0.5) * 1.25, v - 0.5)
      if (oval > 0.44) return 1
      const head = Math.hypot((u - 0.5) * 1.5, v - 0.64) < 0.15
      const bust = v < 0.46 && v > 0.14 && Math.abs(u - 0.5) < 0.2 + (0.46 - v) * 0.4
      if (head || bust) return 0
      return v > 0.5 ? 3 : 2
    },
  }
  const face = quad(
    [x - w / 2, y - h / 2, ROOM.back + 0.026],
    [x + w / 2, y - h / 2, ROOM.back + 0.026],
    [x + w / 2, y + h / 2, ROOM.back + 0.026],
    [x - w / 2, y + h / 2, ROOM.back + 0.026],
    picture,
  )
  return merge(frame, face)
}

/** A worn rug under the mirror and the form. */
function rug(): Mesh {
  return plane([-0.55, -2.3], [1.55, -0.35], 0.006, [6, 6], {
    ramp: ["d0", "g1", "n1", "n2", "n3"],
    ambient: 0.12,
    spread: 0.5,
    texture: (u, v) => {
      const su = (u + 0.55) / 2.1
      const sv = (v + 2.3) / 1.95
      const edge = Math.min(su, 1 - su, sv, 1 - sv)
      if (edge < 0.04) return -1.2
      if (edge < 0.09) return 1.2
      return Math.abs(((su * 8) % 1) - 0.5) + Math.abs(((sv * 7) % 1) - 0.5) > 0.74 ? 0.6 : -0.3
    },
  })
}

// ── flames and the moth ─────────────────────────────────────────────────

/** A camera-facing rectangle at `at`: `r` to each side, `r · aspect` up and down. */
function billboard(at: Vec3, r: number, frame: Frame, material: Material, aspect = 1): Mesh {
  const [rx, ry, rz] = frame.right
  const [ux, uy, uz] = frame.up
  const corner = (sx: number, sy: number): Vec3 => [
    at[0] + rx * sx * r + ux * sy * r * aspect,
    at[1] + ry * sx * r + uy * sy * r * aspect,
    at[2] + rz * sx * r + uz * sy * r * aspect,
  ]
  return quad(corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1), material)
}

/** A flame: two crossed leaves of light, and a halo of stippled amber round it. */
function flame(at: Vec3, strength: number, frame: Frame): Mesh {
  const h = 0.055 * (0.8 + 0.35 * strength)
  const w = 0.024
  const leaf = (angle: number) =>
    translate(rotateY(quad([-w, 0, 0], [w, 0, 0], [w, h, 0], [-w, h, 0], FLAME), angle), [
      at[0],
      at[1] - 0.03,
      at[2],
    ])
  const halo = billboard([at[0], at[1] + 0.01, at[2]], 0.05 + 0.025 * strength, frame, GLOW)
  return merge(leaf(0.3), leaf(0.3 + Math.PI / 2), halo)
}

function moth(state: AtelierState, frame: Frame): Mesh {
  const span = 0.028 * (0.55 + 0.45 * Math.abs(state.wing))
  return billboard(state.moth, span, frame, MOTH, 0.024 / span)
}

// ── assembly ────────────────────────────────────────────────────────────

let cached: { of: MirrorFit; mesh: Mesh } | null = null

/** Everything that never changes, built once — and again only if the mirror is refitted. */
function staticRoom(): Mesh {
  const of = currentFit()
  if (cached && cached.of.width === of.width && cached.of.height === of.height) {
    return cached.mesh
  }
  const mesh = merge(
    walls(),
    windowFrame(),
    rug(),
    mirrorBody(of),
    candleStand(),
    table(),
    dressForm(),
    railIron(),
    portrait(),
  )
  cached = { of, mesh }
  return mesh
}

export function buildScene(state: AtelierState, frame: Frame): Mesh[] {
  return [
    staticRoom(),
    glass(currentFit(), state),
    night(state),
    rain(state),
    curtain(state),
    drape(state),
    railCloth(state),
    flame(CANDLE_AT, state.flame, frame),
    flame(SCONCE_AT, state.sconce, frame),
    moth(state, frame),
  ]
}

/** Used by the tests that check the room holds together. */
export const SCENE = { ROOM, WINDOW, TABLE, RAIL, FORM_AT, CANDLE_AT, SCONCE_AT } as const
