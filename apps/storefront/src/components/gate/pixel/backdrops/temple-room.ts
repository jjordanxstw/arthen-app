/**
 * The fallen gate, as geometry.
 *
 * A ruined temple by moonlight. The cella wall has come down to a few
 * courses, and in the middle of it a marble doorway still stands — jambs,
 * lintel, cornice — opening onto nothing: the menu is read against the dark
 * inside it. Two fluted columns flank it; a third is broken off at the
 * shoulder, its drum lying where it rolled. On the steps to the right an
 * angel kneels under a robe, head bowed toward the door, one wing raised and
 * spread, the other broken and trailing down the steps. Ivy on the near
 * column, a skull and a bone in the rubble, fog along the floor, feathers
 * coming down out of the dark, a raven on the broken column, grass in the
 * joints, and the moon over the fallen wall with clouds crossing it. The
 * raised wing stirs in the draught, the raven turns its head to it, and the
 * stars come and go.
 *
 * World space: x right, y up with the ground at 0, z toward the viewer. The
 * temple floor is a step up at 0.9; the doorway stands in a vertical wall at
 * z = −1 and faces the viewer square-on, so the eye looks level at it. The
 * door's width is fixed and its height follows the menu; the moon is placed
 * on a ray from the eye so it always sits over the fallen wall to the right
 * of the door, whatever the gate's shape.
 *
 * The clock, the camera and the lights are next door in `temple.ts`.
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
  rotateX,
  rotateY,
  rotateZ,
  scale,
  type TubeStep,
  translate,
  tube,
  type Vec3,
} from "../gfx/mesh"
import type { Frame, Material } from "../gfx/render"
import { smooth } from "../loop"
import type { Swatch } from "../palette"
import { hash, hash2, range } from "../rng"
import type { TempleState } from "./temple"

// ── the door's numbers ──────────────────────────────────────────────────

/** Where the doorway stands, how wide it is, and where its threshold sits. */
export const DOOR = { cx: 0, z: -1.0, foot: 0.9, width: 1.15 } as const

/** The doorway faces the viewer square-on. */
export const DOOR_NORMAL: Vec3 = [0, 0, 1]

/** What the doorway was last fitted to, metres. */
export interface DoorFit {
  readonly width: number
  readonly height: number
}

/** A desktop gate's fit, so the room stands up before any panel is measured. */
export const NOMINAL_FIT: DoorFit = { width: DOOR.width, height: DOOR.width * 1.5 }

let fit: DoorFit = NOMINAL_FIT

/** Where the eye last stood — the moon hangs on a ray from it. */
let eye: Vec3 = [DOOR.cx, DOOR.foot + NOMINAL_FIT.height / 2, DOOR.z + 4.2]

export function currentFit(): DoorFit {
  return fit
}

export function currentEye(): Vec3 {
  return eye
}

/** Refit the doorway; the static room is rebuilt on the next frame if it changed. */
export function setFit(next: DoorFit): DoorFit {
  if (Math.abs(next.width - fit.width) > 1e-9 || Math.abs(next.height - fit.height) > 1e-9) {
    fit = next
  }
  return fit
}

export function setEye(next: Vec3): void {
  eye = next
}

/** Where the void's centre is for a fit: the threshold stays put, the lintel rises. */
export function voidCentre(of: DoorFit): Vec3 {
  return [DOOR.cx, DOOR.foot + of.height / 2, DOOR.z]
}

/** The four corners of the dark inside the door — what the anchor promises to land. */
export function voidCorners(of: DoorFit): readonly [Vec3, Vec3, Vec3, Vec3] {
  const hw = of.width / 2
  const top = DOOR.foot + of.height
  return [
    [DOOR.cx - hw, DOOR.foot, DOOR.z],
    [DOOR.cx + hw, DOOR.foot, DOOR.z],
    [DOOR.cx + hw, top, DOOR.z],
    [DOOR.cx - hw, top, DOOR.z],
  ]
}

// ── materials ───────────────────────────────────────────────────────────

const TAU = Math.PI * 2

/** Marble: cold where the moon does not reach, bone where it does. */
const MARBLE: Material = {
  ramp: ["m2", "m3", "m4", "m5", "m6", "m7", "c5", "c6"],
  ambient: 0.07,
  spread: 0.72,
}
/** The same stone, weathered: it never gets to bone. */
const STONE: Material = { ramp: ["m0", "m1", "m2", "m3", "m4", "m5"], ambient: 0.07, spread: 0.6 }
/** The wall is the same marble, weathered darker, so the doorway stands off it. */
const WALL: Material = {
  ramp: ["m1", "m2", "m3", "m4", "m5", "m6"],
  ambient: 0.05,
  spread: 0.55,
}
const PAVING: Material = {
  ramp: ["m0", "m1", "m2", "m3", "m4"],
  ambient: 0.05,
  spread: 0.45,
  // uv runs in metres on a plane: slabs a little under a metre, with joints;
  // one slab in three is cracked across, and lichen has got into some.
  texture: (u, v) => {
    const s = 0.9
    const fu = (((u / s) % 1) + 1) % 1
    const fv = (((v / s) % 1) + 1) % 1
    if (Math.min(fu, 1 - fu, fv, 1 - fv) < 0.04) return -1.2
    const cu = Math.floor(u / s)
    const cv = Math.floor(v / s)
    const slab = hash2(cu, cv)
    if (slab > 0.66 && Math.abs(fu - 0.5 - 0.28 * Math.sin(fv * 9 + slab * 20)) < 0.035) return -1.1
    if (slab < 0.18 && hash2(Math.floor(u * 6), Math.floor(v * 6)) > 0.55) return -0.55
    return slab * 0.8 - 0.4
  },
}
const GROUND: Material = { ramp: ["d0", "m0", "m1", "m2"], ambient: 0.05, spread: 0.4 }
const FLUTED: Material = {
  ...MARBLE,
  // Twenty flutes round the shaft: a dark channel between each pair, and
  // here and there a chip where a flute's edge has gone.
  texture: (u, v) => {
    if (Math.abs(((u * 20) % 1) - 0.5) < 0.16) return -1.3
    return hash2(Math.floor(u * 20), Math.floor(v * 9)) > 0.94 ? 0.7 : 0
  },
}
const ROBE: Material = {
  ...MARBLE,
  // Folds falling from the shoulders, deeper toward the hem.
  texture: (u, v) => {
    const fold = Math.sin(u * TAU * 7 + v * 1.4)
    return fold > 0.62 ? -1.1 * (1 - v * 0.5) : fold < -0.75 ? 0.5 : 0
  },
}
/** The hood: the robe again, open at the front, the opening closing toward its point. */
const HOOD: Material = {
  ...ROBE,
  cutout: (u, v) => v > 0.08 && v < 0.9 && Math.abs(u - 0.5) < 0.2 - 0.1 * v,
}
/** Inside the hood, and the face in it: a dark the moon does not get into. */
const SHADOW: Material = { ramp: ["d0", "d0", "d1", "d2"], ambient: 0.1, spread: 0.35 }
const FEATHER_STONE: Material = {
  ...MARBLE,
  doubleSided: true,
  // The shaft down the middle and the barbs off it.
  texture: (u, v) => (Math.abs(u - 0.5) < 0.05 ? -0.9 : Math.sin(v * 70) > 0.75 ? -0.35 : 0),
  // A rounded tip, and a notch or two along the vane.
  cutout: (u, v) => {
    if (v > 0.82) {
      const t = (v - 0.82) / 0.18
      return Math.abs(u - 0.5) > 0.5 * Math.sqrt(Math.max(0, 1 - t * t))
    }
    return v < 0.08 && Math.abs(u - 0.5) > 0.3
  },
}
const FEATHER: Material = {
  ramp: ["m4", "m6", "c4", "c6"],
  ambient: 0.4,
  spread: 0.5,
  doubleSided: true,
  cutout: (u, v) => Math.abs(u - 0.5) > 0.5 * Math.sin(Math.PI * Math.min(1, v * 1.1)) * 0.96,
}
const IVY: Material = {
  ramp: ["d1", "d2", "g2", "g3"],
  ambient: 0.2,
  spread: 0.8,
  doubleSided: true,
  // A pointed heart, which is what ivy is.
  cutout: (u, v) => {
    const x = Math.abs(u - 0.5) * 2
    const top = v > 0.5 ? 1 - (v - 0.5) * 2.2 + 0.25 * Math.sin(x * Math.PI) : 1 - (0.5 - v) * 1.6
    return x > Math.max(0, top)
  },
}
/** A meander cut into the lintel: the Greek key, one cell after another. */
const FRIEZE: Material = {
  ...MARBLE,
  texture: (u, v) => {
    if (v < 0.1 || v > 0.9) return 0
    const cu = (u * 14) % 1
    const cv = (v - 0.1) / 0.8
    const groove =
      cv > 0.82 ||
      cv < 0.18 ||
      (cu < 0.16 && cv > 0.34) ||
      (cu > 0.3 && cu < 0.72 && cv > 0.48 && cv < 0.66) ||
      (cu > 0.56 && cu < 0.72 && cv > 0.18 && cv < 0.66) ||
      (cu > 0.86 && cv < 0.5)
    return groove ? -1.4 : 0.2
  },
}
/** A jamb's face: a sunk panel with a bead round it, and the lines of a few letters. */
const PANELLED: Material = {
  ...MARBLE,
  texture: (u, v) => {
    const inU = u > 0.18 && u < 0.82
    const inV = v > 0.04 && v < 0.96
    const edgeU = Math.min(Math.abs(u - 0.18), Math.abs(u - 0.82))
    const edgeV = Math.min(Math.abs(v - 0.04), Math.abs(v - 0.96))
    if (inU && inV && (edgeU < 0.07 || edgeV < 0.012)) return -1.3
    if (inU && inV) {
      const row = Math.floor(v * 26)
      if (row % 2 === 1 && hash2(Math.floor(u * 6), row) > 0.55 && v > 0.3 && v < 0.75) return -0.9
      return -0.2
    }
    return 0
  },
}
/** Dentils under the cornice: little blocks with gaps between. */
const DENTILS: Material = {
  ...MARBLE,
  texture: (u, v) => (v < 0.55 && (u * 30) % 1 > 0.55 ? -1.5 : 0),
}
const FEATHER_DARK: Material = {
  ...MARBLE,
  ramp: ["m0", "m1", "m2", "m3", "m4", "m5"],
  ambient: 0.06,
  spread: 0.55,
  doubleSided: true,
  texture: (u, v) => (Math.abs(u - 0.5) < 0.05 ? -0.9 : Math.sin(v * 70) > 0.75 ? -0.35 : 0),
  cutout: (u, v) => {
    if (v > 0.82) {
      const t = (v - 0.82) / 0.18
      return Math.abs(u - 0.5) > 0.5 * Math.sqrt(Math.max(0, 1 - t * t))
    }
    return v < 0.08 && Math.abs(u - 0.5) > 0.3
  },
}
const RAVEN: Material = { ramp: ["d0", "d1", "d2", "g2"], ambient: 0.15, spread: 0.6 }
/** Old iron and silver: the sword's guard and pommel. */
const PEWTER: Material = { ramp: ["m3", "m4", "m5", "m6", "m7"], ambient: 0.14, spread: 0.7 }
/** Blood, wet where it is fresh: the one thing in the picture that is not grey. */
const BLOOD: Material = { ramp: ["x0", "x1", "x2", "x3"], ambient: 0.3, spread: 0.55 }
/** A footprint: a sole and five toes, cut from a quad. */
const FOOTPRINT: Material = {
  ...BLOOD,
  doubleSided: true,
  cutout: (u, v) => {
    const sole = Math.hypot((u - 0.5) * 2.4, (v - 0.42) * 1.35) < 0.5
    const ball = Math.hypot((u - 0.5) * 2.1, (v - 0.68) * 2.2) < 0.5
    const toe = (tx: number, ty: number, r: number) => Math.hypot((u - tx) * 3, (v - ty) * 3) < r
    const toes =
      toe(0.32, 0.86, 0.3) || toe(0.44, 0.9, 0.26) || toe(0.55, 0.9, 0.24) || toe(0.66, 0.87, 0.22)
    return !(sole || ball || toes)
  },
}
/** A stain on stone: irregular, darker at its edge where it has dried. */
const STAIN: Material = {
  ...BLOOD,
  doubleSided: true,
  texture: (u, v) => (Math.hypot(u - 0.5, v - 0.5) > 0.34 ? -1.2 : 0.4),
  cutout: (u, v) => {
    const a = Math.atan2(v - 0.5, u - 0.5)
    const edge = 0.36 + 0.09 * Math.sin(a * 3 + 0.8) + 0.05 * Math.sin(a * 7 + 2.1)
    return Math.hypot(u - 0.5, v - 0.5) > edge
  },
}
const BLADE: Material = {
  ramp: ["m3", "m4", "m5", "m6", "m7", "c5", "c6"],
  ambient: 0.12,
  spread: 0.8,
  // A fuller down the middle, and the edges catching the moon.
  texture: (u, _v) => (Math.abs(u - 0.5) < 0.12 ? -1.1 : Math.abs(u - 0.5) > 0.4 ? 1.4 : 0),
}
const BAT: Material = {
  ramp: ["d0", "d0"],
  emissive: true,
  doubleSided: true,
  // Body in the middle, two scalloped wings either side.
  cutout: (u, v) => {
    const x = Math.abs(u - 0.5) * 2
    if (x < 0.1) return Math.abs(v - 0.5) > 0.42
    const scallop = 0.34 + 0.16 * Math.abs(Math.sin(x * 9.4)) - 0.28 * x * x
    return Math.abs(v - 0.55) > Math.max(0, scallop) || x > 0.98
  },
}
const STAR: Material = {
  ramp: ["m3", "c4", "c6"],
  emissive: true,
  doubleSided: true,
  // A bright head and a tail that thins away behind it.
  cutout: (u, v) => Math.abs(v - 0.5) > 0.5 * (1 - u) ** 2 + 0.02,
  paint: (u, _v) => (u > 0.8 ? 2 : u > 0.4 ? 1 : 0),
}
/** A statue's face, gone blank: shallow eyes, the brow and nose and mouth as light and shade. */
const FACE: Material = {
  ...MARBLE,
  texture: (u, v) => {
    const eye = Math.min(
      Math.hypot((u - 0.4) * 3.4, (v - 0.56) * 5),
      Math.hypot((u - 0.6) * 3.4, (v - 0.56) * 5),
    )
    if (eye < 0.3) return -2.2
    if (Math.abs(u - 0.5) < 0.04 && v > 0.36 && v < 0.6) return 0.9
    if (v > 0.6 && v < 0.66 && Math.abs(u - 0.5) < 0.24) return 0.6
    if (Math.abs(v - 0.3) < 0.02 && Math.abs(u - 0.5) < 0.12) return -1.4
    return 0
  },
}
const GRASS: Material = {
  ramp: ["d1", "g2", "g3"],
  ambient: 0.2,
  spread: 0.6,
  doubleSided: true,
  // Five blades, each narrowing to its tip.
  cutout: (u, v) => Math.abs(((u * 5) % 1) - 0.5) > 0.3 * (1 - v) + 0.02,
}
/** Far things, seen only as shapes against the sky: cypresses, a colonnade with no roof. */
const SILHOUETTE: Material = { ramp: ["d0", "d0", "d1", "d2"], ambient: 0.25, spread: 0.4 }
/** A stem, a tendril: the darkest thing in the ivy. */
const STEM: Material = { ramp: ["d0", "d1", "d2"], ambient: 0.2, spread: 0.5 }
/** A marble jar, banded round its shoulder and cracked down its side. */
const JAR: Material = {
  ...STONE,
  doubleSided: true,
  texture: (u, v) => {
    if (Math.abs(u - 0.32 - 0.05 * Math.sin(v * 26)) < 0.02 && v > 0.1 && v < 0.75) return -1.5
    if (v > 0.6 && v < 0.68) return (u * 14) % 1 < 0.5 ? -1.2 : 0.3
    return 0
  },
  // A bite out of the lip.
  cutout: (u, v) => u > 0.62 && u < 0.86 && v > 0.8,
}
/** A rose, in the one hue there is: a knot of dark petals. */
const ROSE: Material = {
  ramp: ["x0", "x1", "x2", "x3"],
  ambient: 0.25,
  spread: 0.7,
  texture: (u, v) => ((u * 3 + v * 2) % 1 < 0.3 ? -1 : 0.4),
}
/** A petal, lying or falling: a teardrop cut from a quad. */
const PETAL: Material = {
  ramp: ["x0", "x1", "x2", "x3"],
  ambient: 0.35,
  spread: 0.6,
  doubleSided: true,
  cutout: (u, v) => Math.abs(u - 0.5) > 0.5 * Math.sin(Math.PI * Math.min(1, v * 1.15)) * 0.9,
}
/** A cobweb in a corner of the doorway: spokes from the corner, and the rings across them. */
const WEB: Material = {
  ramp: ["m2", "m3", "m4"],
  ambient: 0.4,
  spread: 0.5,
  doubleSided: true,
  stipple: 0.55,
  cutout: (u, v) => {
    const dx = u
    const dy = 1 - v
    const r = Math.hypot(dx, dy)
    if (r > 0.98) return true
    const a = Math.atan2(dy, dx) / (Math.PI / 2)
    const spoke = Math.abs(((a * 6) % 1) - 0.5) < 0.06
    const ring = Math.abs(((r * 5) % 1) - 0.5) < 0.09
    return !(spoke || ring)
  },
}
/** The raven's wings, spread for a beat: notched at the tip. */
const RAVEN_WING: Material = {
  ...RAVEN,
  doubleSided: true,
  cutout: (u, v) => v > 0.84 && (u * 4) % 1 < 0.3,
}
/** Birds far off, only ever a shape. The caller cuts the shape. */
const FAR_BIRD: Material = { ramp: ["d0", "d0"], emissive: true, doubleSided: true }
/** The puddle: what the eye sees in it is decided per pixel by the caller. */
const WATER_RAMP: readonly Swatch[] = ["d0", "m0", "m1", "m5", "c4"]
const SKULL: Material = {
  ramp: ["m2", "m3", "m4", "m5", "m6", "c4"],
  ambient: 0.1,
  spread: 0.8,
  // The sockets and the nose are holes: very dark whatever the light.
  texture: (u, v) => {
    const socket = Math.min(
      Math.hypot((u - 0.41) * 3.2, (v - 0.52) * 2.4),
      Math.hypot((u - 0.59) * 3.2, (v - 0.52) * 2.4),
    )
    if (socket < 0.28) return -6
    if (Math.hypot((u - 0.5) * 6, (v - 0.4) * 3) < 0.25) return -5
    if (v < 0.3 && v > 0.22 && Math.abs(((u * 24) % 1) - 0.5) < 0.2 && Math.abs(u - 0.5) < 0.18)
      return -2
    return 0
  },
}

// ── the room ────────────────────────────────────────────────────────────

const ROOM = { left: -12, right: 16, back: -22, front: 9, ceiling: 22 } as const

/** The temple floor, and the ground it stands above. */
const FLOOR = { top: 0.9, back: -4.4, front: 0.2, left: -6.5, right: 8.5 } as const

/** Where the angel kneels, and where its shoulders are. */
export const ANGEL_AT: Vec3 = [2.15, FLOOR.top, -0.72]
/**
 * The figure is built facing the door (−x) and then turned this much toward
 * the lens, so it is read in three-quarter: the hood, both arms and the sword
 * in front of it all show, and the raised wing goes up and away behind.
 */
const ANGEL_TURN = 0.4
const SHOULDER: Vec3 = [ANGEL_AT[0] - 0.1, ANGEL_AT[1] + 0.82, ANGEL_AT[2]]

/** The two whole columns either side of the door, and the broken one. */
const COLUMN = { x: 1.3, z: -0.82, height: 4.1, radius: 0.2 } as const
const STUMP: Vec3 = [3.25, FLOOR.top, -0.35]

function ground(): Mesh {
  const earth = plane([ROOM.left, FLOOR.front + 0.9], [ROOM.right, ROOM.front], 0, [10, 6], GROUND)
  const top = plane(
    [FLOOR.left, FLOOR.back],
    [FLOOR.right, FLOOR.front],
    FLOOR.top,
    [16, 6],
    PAVING,
  )
  // Three steps down to the ground, the top one the floor's own edge.
  const riser = (y0: number, y1: number, z0: number, z1: number) =>
    box([FLOOR.left, y0, z0], [FLOOR.right, y1, z1], STONE)
  const steps = merge(
    riser(0.6, FLOOR.top, FLOOR.front - 0.4, FLOOR.front),
    riser(0.3, 0.6, FLOOR.front, FLOOR.front + 0.45),
    riser(0, 0.3, FLOOR.front + 0.45, FLOOR.front + 0.9),
  )
  return merge(earth, top, steps)
}

/** The cella wall, down to a few courses, higher where the door still holds it. */
function walls(of: DoorFit): Mesh {
  const hw = of.width / 2 + 0.17
  const profile = (x: number) => {
    const away = Math.max(0, Math.abs(x) - hw)
    const base = 2.35 - 0.7 * smooth(away / 1.6) + 0.22 * Math.sin(x * 1.1 + 0.4)
    return base - 0.22 * hash2(Math.floor(x * 4), 5) - (x > 3.2 ? 0.3 : 0)
  }
  const piece = (x0: number, x1: number, seed: number) => {
    const yTop = 2.7
    return gridQuad(
      [x0, FLOOR.top, DOOR.z],
      [x1, FLOOR.top, DOOR.z],
      [x1, yTop, DOOR.z],
      [x0, yTop, DOOR.z],
      [Math.max(2, Math.round((x1 - x0) * 1.6)), 4],
      {
        ...WALL,
        texture: (u, v) => {
          const x = x0 + u * (x1 - x0)
          const y = FLOOR.top + v * (yTop - FLOOR.top)
          const course = Math.floor(y / 0.48)
          const along = x / 1.05 + (course % 2) * 0.5
          const joint =
            Math.abs((along % 1) - 0.5) > 0.475 || Math.abs(((y / 0.48) % 1) - 0.5) > 0.46
          if (joint) return -0.7
          return hash2(Math.floor(along), course + seed) * 0.5 - 0.25
        },
        cutout: (u, v) => {
          const x = x0 + u * (x1 - x0)
          const y = FLOOR.top + v * (yTop - FLOOR.top)
          return y > profile(x)
        },
      },
    )
  }
  return merge(piece(-5.5, -hw, 1), piece(hw, 7.5, 2))
}

/** The doorway: jambs, lintel, cornice, threshold — everything but the dark. */
function doorway(of: DoorFit): Mesh {
  const hw = of.width / 2
  const top = DOOR.foot + of.height
  const zBack = DOOR.z - 0.28
  const zFront = DOOR.z + 0.1
  const jamb = (x0: number, x1: number) =>
    box([x0, DOOR.foot, zBack], [x1, top, zFront], MARBLE, { south: PANELLED })
  const lintel = box([-hw - 0.34, top, zBack], [hw + 0.34, top + 0.24, zFront], MARBLE, {
    south: FRIEZE,
  })
  const cornice = box(
    [-hw - 0.44, top + 0.24, zBack],
    [hw + 0.44, top + 0.34, zFront + 0.06],
    MARBLE,
    { south: DENTILS },
  )
  // A medallion on the part of the pediment that still stands: a ring, worn.
  const medallion = quad(
    [-hw * 0.55 - 0.16, top + 0.4, DOOR.z + 0.03],
    [-hw * 0.55 + 0.16, top + 0.4, DOOR.z + 0.03],
    [-hw * 0.55 + 0.16, top + 0.72, DOOR.z + 0.03],
    [-hw * 0.55 - 0.16, top + 0.72, DOOR.z + 0.03],
    {
      ...MARBLE,
      doubleSided: true,
      texture: (u, v) => (Math.hypot(u - 0.5, v - 0.5) < 0.2 ? -0.6 : 0.4),
      cutout: (u, v) => {
        const r = Math.hypot(u - 0.5, v - 0.5)
        return r > 0.5 || (r < 0.34 && r > 0.2) || (r < 0.1 && hash2(Math.floor(u * 9), 3) > 0.5)
      },
    },
  )
  // A fragment of pediment, broken away on the right.
  const pediment = quad(
    [-hw - 0.44, top + 0.34, DOOR.z + 0.02],
    [hw + 0.44, top + 0.34, DOOR.z + 0.02],
    [hw + 0.44, top + 0.34 + 0.42, DOOR.z + 0.02],
    [-hw - 0.44, top + 0.34 + 0.42, DOOR.z + 0.02],
    {
      ...MARBLE,
      doubleSided: true,
      cutout: (u, v) => {
        const slope = 1 - Math.abs(u - 0.5) * 2
        if (v > slope) return true
        // The right half has fallen: a ragged break climbing from the cornice.
        return u > 0.56 && v > 0.12 + 0.35 * hash2(Math.floor(u * 22), 9) * (u - 0.5)
      },
    },
  )
  const threshold = box(
    [-hw - 0.2, DOOR.foot - 0.06, zBack],
    [hw + 0.2, DOOR.foot - 0.001, DOOR.z + 0.34],
    STONE,
  )
  // A capital's worth of moulding at the top of each jamb.
  const ear = (x0: number, x1: number) =>
    box([x0, top - 0.3, zBack], [x1, top, zFront + 0.03], MARBLE)
  return merge(
    jamb(-hw - 0.17, -hw),
    jamb(hw, hw + 0.17),
    ear(-hw - 0.22, -hw),
    ear(hw, hw + 0.22),
    lintel,
    cornice,
    pediment,
    medallion,
    threshold,
  )
}

/** No pixel of the dark under the menu goes above this step of its ramp. */
export const VOID_MAX_STEP = 1.4

/**
 * The dark inside the door. Not a wall: a nothing, a little paler at the
 * threshold where the fog gets in, with a few motes rising through it. It is
 * what the menu is read against, so it stays under the second step.
 */
export function voidMaterial(state: TempleState): Material {
  const phase = state.phase
  const eyes = state.eyes
  return {
    ramp: ["d0", "d1", "m0", "m1", "m2", "x2", "x3"],
    emissive: true,
    paint: (u, v) => {
      // Two points of red, high in the dark between the mark and the menu,
      // that open for a moment once a loop and blink once before they go.
      if (eyes > 0.05) {
        const dy = Math.abs(v - 0.845)
        const near = Math.min(Math.abs(u - 0.44), Math.abs(u - 0.56))
        if (dy < 0.004 * eyes && near < 0.012 * eyes) return 6
        if (
          dy < 0.008 * eyes &&
          near < 0.02 * eyes &&
          hash2(Math.floor(u * 200), Math.floor(v * 300)) > 0.5
        )
          return 5
      }
      for (let k = 0; k < 10; k++) {
        const mx = 0.08 + 0.84 * hash(k + 40)
        const my = (phase * (1 + (k % 2)) + hash2(k, 41)) % 1
        if (Math.abs(u - mx) < 0.006 && Math.abs(v - my) < 0.005) return 3
      }
      const edge = Math.min(u, 1 - u)
      if (edge < 0.018) return 1
      return Math.min(VOID_MAX_STEP, 0.12 + 0.75 * (1 - v) ** 2)
    },
  }
}

function theVoid(of: DoorFit, state: TempleState): Mesh {
  const [p0, p1, p2, p3] = voidCorners(of)
  const back = (p: Vec3): Vec3 => [p[0], p[1], p[2] - 0.02]
  return quad(back(p0), back(p1), back(p2), back(p3), voidMaterial(state))
}

/** A fluted Doric column: plinth, shaft, echinus, abacus. */
function column(height: number, sides = 12): Mesh {
  const r = COLUMN.radius
  const plinth = box([-0.42, 0, -0.42], [0.42, 0.14, 0.42], STONE)
  const whole = height > 3
  const profile = whole
    ? [
        { y: 0.14, radius: r },
        { y: height - 0.7, radius: r * 0.86 },
        { y: height - 0.32, radius: r * 0.98 },
        { y: height - 0.16, radius: r * 1.28 },
      ]
    : [
        { y: 0.14, radius: r },
        { y: height, radius: r * 0.92 },
      ]
  const shaft = tube(profile, sides, FLUTED, { capTop: STONE })
  const abacus = whole
    ? box([-r * 1.35, height - 0.16, -r * 1.35], [r * 1.35, height, r * 1.35], MARBLE)
    : { points: [], tris: [] }
  return merge(plinth, shaft, abacus)
}

function columns(): Mesh {
  const near = (x: number) => translate(column(COLUMN.height), [x, FLOOR.top, COLUMN.z])
  const stump = translate(column(1.5, 10), STUMP)
  // The drum that came off it, lying on its side, and a chunk of capital.
  // Lying across the floor, side-on to the lens, so it reads as a drum and
  // not a disc.
  const drum = translate(
    rotateY(
      rotateX(
        cylinder(COLUMN.radius * 0.9, -0.32, 0.32, 10, FLUTED, { capBottom: STONE }),
        Math.PI / 2,
      ),
      1.15,
    ),
    [STUMP[0] + 0.55, FLOOR.top + COLUMN.radius * 0.9, STUMP[2] + 0.75],
  )
  // Two more a long way back, most of them lost in the dark.
  const far = (x: number, z: number, h: number) => translate(column(h), [x, FLOOR.top, z])
  return merge(
    near(-COLUMN.x),
    near(COLUMN.x),
    stump,
    drum,
    far(-2.9, -3.9, 4.1),
    far(5.6, -3.9, 4.1),
    far(4.2, -3.9, 2.6),
  )
}

/**
 * A wing: feathers fanned off an arm that runs from the shoulder up to the
 * wrist. Near the shoulder they hang, at the wrist they reach out and up.
 * Built in its own plane, x out from the body and y up, to be turned and
 * placed by the caller.
 */
function wing(
  count: number,
  reach: number,
  skip: readonly number[] = [],
  material: Material = FEATHER_STONE,
  sway = 0,
  from = -100,
  to = 40,
): Mesh {
  const parts: Mesh[] = []
  const wristX = 0.62 * reach
  const wristY = 0.6 * reach
  const arm = (t: number): readonly [number, number] => [
    2 * (1 - t) * t * 0.2 * reach + t * t * wristX,
    2 * (1 - t) * t * 0.55 * reach + t * t * wristY,
  ]
  const layer = (n: number, lengthAt: (t: number) => number, z: number, widthScale: number) => {
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1)
      if (skip.includes(i)) continue
      const [ox, oy] = arm(t)
      // The tips give most to the wind; the roots are held by the arm.
      const angle = (from + (to - from) * smooth(t) + sway * (1.5 + 5 * t)) * (Math.PI / 180)
      const length = lengthAt(t)
      const w = widthScale * (0.15 - 0.05 * t)
      const dx = Math.cos(angle)
      const dy = Math.sin(angle)
      const px = -dy
      const py = dx
      const p = (along: number, side: number): Vec3 => [
        ox + dx * along + px * side,
        oy + dy * along + py * side,
        z + i * 0.004,
      ]
      parts.push(quad(p(0, -w / 2), p(0, w / 2), p(length, w * 0.3), p(length, -w * 0.3), material))
    }
  }
  layer(count, (t) => reach * (0.42 + 0.78 * smooth(t)), 0, 1)
  layer(Math.round(count * 0.6), (t) => reach * (0.24 + 0.3 * t), 0.03, 0.9)
  return merge(...parts)
}

/**
 * A limb: a low-sided cylinder from `a` to `b`, closed at both ends, `taper`
 * being the far end's radius as a share of the near one's. The tube is built
 * upright and turned with a proper rotation, so its winding survives.
 */
function strut(
  a: Vec3,
  b: Vec3,
  radius: number,
  sides: number,
  material: Material,
  taper = 1,
): Mesh {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const dz = b[2] - a[2]
  const len = Math.hypot(dx, dy, dz) || 1
  const ax = dx / len
  const ay = dy / len
  const az = dz / len
  const [rx, ry, rz]: Vec3 = Math.abs(ay) > 0.9 ? [1, 0, 0] : [0, 1, 0]
  // u ⟂ axis, then v = u × axis: a right-handed (u, axis, v).
  let ux = ry * az - rz * ay
  let uy = rz * ax - rx * az
  let uz = rx * ay - ry * ax
  const ul = Math.hypot(ux, uy, uz) || 1
  ux /= ul
  uy /= ul
  uz /= ul
  const vx = uy * az - uz * ay
  const vy = uz * ax - ux * az
  const vz = ux * ay - uy * ax
  const upright = tube(
    [
      { y: 0, radius },
      { y: len, radius: radius * taper },
    ],
    sides,
    material,
    { capTop: material, capBottom: material },
  )
  return mapPoints(upright, ([x, y, z]) => [
    a[0] + ux * x + ax * y + vx * z,
    a[1] + uy * x + ay * y + vy * z,
    a[2] + uz * x + az * y + vz * z,
  ])
}

/** The hood's profile, from the neck ring up to its point. */
const COWL: readonly TubeStep[] = [
  { y: -0.05, radius: 0.19 },
  { y: 0.08, radius: 0.185 },
  { y: 0.18, radius: 0.165 },
  { y: 0.25, radius: 0.12 },
  { y: 0.3, radius: 0.05 },
]

/**
 * The angel: a figure kneeling under a hooded robe, head bowed, both hands on
 * the pommel of a sword stood point-down in the floor in front of it; one
 * wing raised into the moon, the other broken and lying where it fell. Built
 * facing the door and turned toward the lens, so it reads in three-quarter.
 * It breathes, and the raised wing stirs in the draught, so it is built
 * every frame.
 */
function angel(state: TempleState): Mesh {
  const breath = 1 + 0.012 * state.breath
  const waist = 0.42
  // Kneeling, sat back on its heels: the robe over the thighs, its hem spread
  // on the floor — longer front to back, where the knees are, than side to
  // side. Narrowing all the way up: a step outward would face the ground and
  // read as a belt of shadow across the body.
  const lower = mapPoints(
    tube(
      [
        { y: 0, radius: 0.42 },
        { y: 0.08, radius: 0.38 },
        { y: 0.24, radius: 0.31 },
        { y: 0.36, radius: 0.27 },
        { y: waist, radius: 0.245 },
      ],
      12,
      ROBE,
      { capTop: MARBLE, capBottom: STONE },
    ),
    ([x, y, z]) => [x - 0.03 + y * 0.1, y, z * 0.78],
  )
  // The torso, wider across the shoulders than front to back, bowed forward
  // from the waist over the sword; it rises with the breath.
  const chest = mapPoints(
    tube(
      [
        { y: waist, radius: 0.25 },
        { y: 0.58, radius: 0.23 },
        { y: 0.74, radius: 0.22 },
        { y: 0.84, radius: 0.17 },
        { y: 0.9, radius: 0.07 },
      ],
      12,
      ROBE,
      { capTop: MARBLE, capBottom: false },
    ),
    ([x, y, z]) => {
      const up = Math.max(0, y - waist)
      return [x * 0.62 - up * 0.38, waist + up * breath, z]
    },
  )
  const neck: Vec3 = [-0.17, waist + 0.46 * breath, 0]
  // The hood over the head, open at the front; inside it a dark, and the
  // face in shadow. Its point lies back over the nape, and all of it is
  // bowed toward the sword. The lining is the same tube mirrored, so its
  // faces point inward and it is seen only through the opening.
  const droop = (mesh: Mesh) =>
    mapPoints(mesh, ([x, y, z]) => [x + Math.max(0, y - 0.12) * 0.5, y, z])
  const head = merge(
    droop(tube(COWL, 12, HOOD, { capTop: MARBLE, capBottom: false })),
    droop(
      scale(
        tube(
          COWL.map((step) => ({ y: step.y, radius: step.radius - 0.012 })),
          12,
          SHADOW,
          { capTop: false, capBottom: false },
        ),
        [-1, 1, 1],
      ),
    ),
    translate(ball(0.095, 5, 8, SHADOW), [-0.03, 0.1, 0]),
  )
  const bowed = translate(rotateZ(head, 0.55), neck)
  // Both arms forward to the sword: the near hand on the pommel, the far one
  // over it. The near sleeve hangs from its elbow.
  const shoulder = (side: number): Vec3 => [-0.1, waist + 0.4 * breath, side * 0.2]
  const elbow = (side: number): Vec3 => [-0.32, 0.68, side * 0.22]
  const pommel: Vec3 = [-0.5, 0.76, 0.16]
  const hand = (side: number, lift: number): Vec3 => [
    pommel[0] + side * 0.01,
    pommel[1] + lift,
    pommel[2] + side * 0.03,
  ]
  const arms = merge(
    strut(shoulder(1), elbow(1), 0.07, 7, ROBE, 0.8),
    strut(elbow(1), hand(1, 0.02), 0.05, 6, ROBE, 0.7),
    strut(shoulder(-1), elbow(-1), 0.07, 7, ROBE, 0.8),
    strut(elbow(-1), hand(-1, 0.09), 0.05, 6, ROBE, 0.7),
    translate(ball(0.045, 3, 6, MARBLE), hand(1, 0.03)),
    translate(ball(0.045, 3, 6, MARBLE), hand(-1, 0.1)),
  )
  const e = elbow(1)
  const sleeve = quad(
    [e[0] + 0.07, e[1] - 0.02, e[2] + 0.02],
    [e[0] - 0.05, e[1] - 0.04, e[2] + 0.04],
    [e[0] + 0.02, e[1] - 0.3, e[2] + 0.05],
    [e[0] + 0.1, e[1] - 0.24, e[2] + 0.03],
    { ...ROBE, doubleSided: true },
  )
  // The sword, point in a crack in the floor, its flat turned to the lens
  // once the figure's own turn is counted — so the blade reads as a blade.
  const blade = translate(rotateY(rotateZ(sword(), 0.06), -0.45 - ANGEL_TURN), [
    pommel[0],
    pommel[1] - 0.22,
    pommel[2],
  ])
  // The raised wing roots at the shoulder blade, turned so its face takes
  // the moon: it is the one bright thing on this side of the picture.
  const raised = translate(
    rotateY(wing(16, 0.82, [], FEATHER_STONE, state.draught, -64, 62), -0.2),
    [0.1, waist + 0.38 * breath, -0.06],
  )
  // The broken wing has come off the far shoulder and lies where it fell,
  // over the floor behind: weathered darker than the rest, and never below
  // the stone it lies on.
  const broken = mapPoints(
    translate(
      rotateY(rotateX(rotateZ(wing(10, 0.66, [2, 6], FEATHER_DARK), -0.7), -1.1), 0.9),
      [0.12, 0.62, -0.16],
    ),
    ([x, y, z]) => [x, Math.max(0.012, y), z],
  )
  const body = merge(lower, chest, bowed, arms, sleeve, blade, raised, broken, bloodStreak(breath))
  return translate(rotateY(body, ANGEL_TURN), ANGEL_AT)
}

/**
 * A ribbon of blood down the robe on the side we see: from the near shoulder,
 * over the flank of the torso, and on down the kneeling robe to its hem.
 */
function bloodStreak(breath: number): Mesh {
  const parts: Mesh[] = []
  const theta = 1.7
  const waist = 0.42
  const torsoAt = (y: number, r: number, side: number): Vec3 => {
    const a = theta + side * (0.06 - 0.03 * (y - waist))
    const up = Math.max(0, y - waist)
    const rr = r + 0.01
    return [Math.cos(a) * rr * 0.62 - up * 0.38, waist + up * breath, Math.sin(a) * rr]
  }
  const skirtAt = (y: number, r: number, side: number): Vec3 => {
    const a = theta + side * 0.05
    const rr = r + 0.01
    return [Math.cos(a) * rr - 0.03 + y * 0.1, y, Math.sin(a) * rr * 0.78]
  }
  const ribbon = (
    at: (y: number, r: number, side: number) => Vec3,
    profile: readonly (readonly [number, number])[],
  ) => {
    for (let i = 0; i < profile.length - 1; i++) {
      const [y0, r0] = profile[i] ?? [0, 0]
      const [y1, r1] = profile[i + 1] ?? [0, 0]
      parts.push(
        quad(at(y0, r0, -1), at(y0, r0, 1), at(y1, r1, 1), at(y1, r1, -1), {
          ...BLOOD,
          doubleSided: true,
          cutout: (u, v) => Math.abs(u - 0.5) > 0.5 * (0.5 + 0.5 * Math.sin(v * 9 + i)),
        }),
      )
    }
  }
  ribbon(torsoAt, [
    [0.8, 0.2],
    [0.74, 0.22],
    [0.58, 0.23],
    [0.44, 0.25],
  ])
  ribbon(skirtAt, [
    [0.42, 0.25],
    [0.36, 0.27],
    [0.24, 0.31],
    [0.08, 0.38],
  ])
  return merge(...parts)
}

/**
 * Where it bled: a pool on the floor under the torn wing, a rivulet to the
 * edge of the floor and drips down the top step, and the footprints it left
 * coming out of the gate — wet and whole at the threshold, fading and
 * smearing to where it fell.
 */
function blood(of: DoorFit): Mesh {
  const parts: Mesh[] = []
  const flat = (mesh: Mesh) => rotateX(mesh, -Math.PI / 2)
  const y = FLOOR.top + 0.005
  // The pool, and a smaller one where the wing lies.
  parts.push(
    translate(
      rotateY(flat(quad([-0.36, 0, 0], [0.36, 0, 0], [0.36, 0.3, 0], [-0.36, 0.3, 0], STAIN)), 0.4),
      [ANGEL_AT[0] + 0.32, y, ANGEL_AT[2] - 0.12],
    ),
    translate(
      rotateY(flat(quad([-0.2, 0, 0], [0.2, 0, 0], [0.2, 0.2, 0], [-0.2, 0.2, 0], STAIN)), -0.3),
      [ANGEL_AT[0] + 0.62, y, ANGEL_AT[2] + 0.36],
    ),
  )
  // A rivulet toward the edge, and two drips down the riser.
  parts.push(
    translate(
      rotateY(
        flat(quad([-0.02, 0, 0], [0.02, 0, 0], [0.03, 0.9, 0], [-0.03, 0.9, 0], BLOOD)),
        0.15,
      ),
      [ANGEL_AT[0] + 0.7, y, ANGEL_AT[2] + 0.5],
    ),
    quad(
      [ANGEL_AT[0] + 0.66, 0.6, FLOOR.front + 0.001],
      [ANGEL_AT[0] + 0.7, 0.6, FLOOR.front + 0.001],
      [ANGEL_AT[0] + 0.7, FLOOR.top, FLOOR.front + 0.001],
      [ANGEL_AT[0] + 0.66, FLOOR.top, FLOOR.front + 0.001],
      BLOOD,
    ),
    quad(
      [ANGEL_AT[0] + 0.74, 0.72, FLOOR.front + 0.001],
      [ANGEL_AT[0] + 0.765, 0.72, FLOOR.front + 0.001],
      [ANGEL_AT[0] + 0.765, FLOOR.top, FLOOR.front + 0.001],
      [ANGEL_AT[0] + 0.74, FLOOR.top, FLOOR.front + 0.001],
      BLOOD,
    ),
  )
  // The footprints: out of the dark, over the threshold, and across to the
  // angel. Left, right, left; each a little fainter than the last.
  const from: Vec3 = [DOOR.cx + of.width * 0.1, y, DOOR.z + 0.05]
  const to: Vec3 = [ANGEL_AT[0] - 0.45, y, ANGEL_AT[2] + 0.1]
  const steps = 7
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1)
    const side = i % 2 === 0 ? -1 : 1
    const x = from[0] + (to[0] - from[0]) * t + 0.03 * Math.sin(i * 1.7)
    const z = from[2] + (to[2] - from[2]) * t + side * 0.09
    const heading = Math.atan2(to[2] - from[2], to[0] - from[0])
    const size = 0.26
    const print = quad(
      [-size * 0.42, 0, 0],
      [size * 0.42, 0, 0],
      [size * 0.42, size, 0],
      [-size * 0.42, size, 0],
      {
        ...FOOTPRINT,
        // Wet and whole at the door; drying, then smeared, by the end.
        stipple: 1 - 0.55 * t,
        texture: () => -1.1 * t,
      },
    )
    // A foot points the way it walks: the print's `v` runs toe-ward, so turn
    // it from +z onto the heading, then lay it flat.
    parts.push(translate(rotateY(flat(print), -heading - Math.PI / 2), [x, y, z]))
  }
  // Where it stood on the threshold, more than a print.
  parts.push(
    translate(
      rotateY(
        flat(quad([-0.22, 0, 0], [0.22, 0, 0], [0.22, 0.16, 0], [-0.22, 0.16, 0], STAIN)),
        0.2,
      ),
      [DOOR.cx + of.width * 0.12, y, DOOR.z + 0.22],
    ),
  )
  return merge(...parts)
}

/**
 * The angel's sword: built point-up about its guard, then turned over so it
 * stands point-down with the pommel 0.22 above the origin. The angel places it.
 */
function sword(): Mesh {
  const blade = box([-0.038, 0.02, -0.005], [0.038, 0.86, 0.005], BLADE, {
    south: BLADE,
    north: BLADE,
  })
  const tipPoint = mapPoints(
    box([-0.038, 0.86, -0.005], [0.038, 0.98, 0.005], BLADE),
    ([x, py, z]) => [x * (1 - (py - 0.86) / 0.12) * 0.9, py, z],
  )
  const guard = box([-0.11, -0.03, -0.014], [0.11, 0.0, 0.014], PEWTER)
  const grip = cylinder(0.018, -0.2, -0.03, 6, DARK_WALNUT_LIKE)
  const pommel = translate(ball(0.03, 3, 6, PEWTER), [0, -0.22, 0])
  return rotateZ(merge(blade, tipPoint, guard, grip, pommel), Math.PI)
}

/** Leather, near enough: a grip the moon does not catch. */
const DARK_WALNUT_LIKE: Material = { ramp: ["d0", "d1", "d2", "d3"], ambient: 0.18, spread: 0.5 }

/** The halo, broken, lying on the steps; and a statue's head in the rubble. */
function relics(): Mesh {
  const halo = translate(
    rotateX(
      rotateZ(
        quad([-0.17, -0.17, 0], [0.17, -0.17, 0], [0.17, 0.17, 0], [-0.17, 0.17, 0], {
          ...MARBLE,
          doubleSided: true,
          texture: (u, v) => (Math.hypot(u - 0.5, v - 0.5) < 0.42 ? 0.8 : 0),
          cutout: (u, v) => {
            const r = Math.hypot(u - 0.5, v - 0.5)
            const a = Math.atan2(v - 0.5, u - 0.5)
            // A ring, with a piece gone.
            return r > 0.5 || r < 0.36 || (a > 0.4 && a < 1.15)
          },
        }),
        0.9,
      ),
      -Math.PI / 2 + 0.12,
    ),
    [1.05, 0.6 + 0.012, FLOOR.front + 0.24],
  )
  // The face is cut into the ball's −x side; a quarter turn brings it to the
  // lens, then the head is laid over on its ear and turned a little for a
  // three-quarter view.
  const head = translate(
    rotateY(
      rotateZ(
        rotateY(
          merge(
            mapPoints(ball(0.17, 6, 12, FACE), ([x, py, z]) => [x * 0.86, py * 1.08, z]),
            cylinder(0.075, -0.24, -0.1, 8, MARBLE, { capBottom: MARBLE }),
          ),
          Math.PI / 2,
        ),
        1.25,
      ),
      0.35,
    ),
    [3.9, FLOOR.top + 0.16, 0.05],
  )
  return merge(halo, head)
}

/** A raven on the end of the cornice over the door, turning its head to the wind. */
function raven(state: TempleState, of: DoorFit): Mesh {
  const body = translate(
    mapPoints(ball(0.075, 4, 8, RAVEN), ([x, y, z]) => [x * 1.6, y * 0.85, z]),
    [0, 0.09, 0],
  )
  const tail = translate(
    rotateZ(box([-0.09, -0.012, -0.025], [0.06, 0.012, 0.025], RAVEN), 0.35),
    [-0.13, 0.08, 0],
  )
  const head = translate(
    rotateY(
      merge(
        ball(0.045, 3, 7, RAVEN),
        translate(
          rotateZ(box([0, -0.01, -0.008], [0.07, 0.01, 0.008], RAVEN), -0.15),
          [0.03, -0.005, 0],
        ),
      ),
      0.35 * state.draught,
    ),
    [0.12, 0.16, 0],
  )
  const legs = merge(
    box([-0.02, 0, -0.03], [-0.005, 0.05, -0.02], RAVEN),
    box([0.01, 0, 0.02], [0.025, 0.05, 0.03], RAVEN),
  )
  // The wings, folded along its sides until it beats them: then they lift
  // about the body and the tips come up and in.
  const spread = 0.08 + 1.15 * state.flap
  const wingOf = (side: number) =>
    rotateX(
      quad(
        [-0.06, 0.1, side * 0.03],
        [0.06, 0.1, side * 0.03],
        [0.02, 0.1, side * 0.24],
        [-0.1, 0.1, side * 0.24],
        RAVEN_WING,
      ),
      -side * spread,
    )
  return translate(rotateY(merge(body, tail, head, legs, wingOf(1), wingOf(-1)), -2.75), [
    of.width / 2 + 0.3,
    DOOR.foot + of.height + 0.34,
    DOOR.z - 0.02,
  ])
}

/** Grass between the flags, where the rain gets in; it leans with the draught. */
function grass(state: TempleState): Mesh {
  const parts: Mesh[] = []
  const tufts: readonly (readonly [number, number, number])[] = [
    [2.55, FLOOR.top, 0.05],
    [3.05, FLOOR.top, -0.95],
    [4.05, FLOOR.top, -0.3],
    [-2.0, FLOOR.top, 0.0],
    [1.15, FLOOR.top, 0.14],
    [3.7, 0.6, 0.35],
    [2.2, 0.3, 0.6],
    [-1.4, 0.3, 0.7],
    [4.6, 0.3, 0.65],
  ]
  tufts.forEach(([x, y, z], i) => {
    const w = range(i, 101, 0.16, 0.26)
    const h = range(i, 102, 0.1, 0.18)
    const lean = 0.18 * state.draught * (0.6 + 0.4 * hash(i + 103))
    const blade = quad([-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, h, 0], [-w / 2, h, 0], GRASS)
    const leaning = mapPoints(blade, ([px, py, pz]) => [px + lean * py, py, pz])
    parts.push(translate(rotateY(leaning, range(i, 104, -0.5, 0.5)), [x, y, z]))
  })
  return merge(...parts)
}

/** Loose feathers on the steps below the broken wing. */
function shedFeathers(): Mesh {
  const parts: Mesh[] = []
  for (let i = 0; i < 6; i++) {
    const x = range(i, 61, 2.1, 3.1)
    const z = range(i, 62, 0.25, 1.0)
    const y = z < FLOOR.front + 0.45 ? 0.6 : z < FLOOR.front + 0.9 ? 0.3 : 0
    const len = range(i, 63, 0.16, 0.26)
    const feather = quad([-0.035, 0, 0], [0.035, 0, 0], [0.035, 0, len], [-0.035, 0, len], {
      ...FEATHER,
      cutout: (u, v) => Math.abs(u - 0.5) > 0.5 * Math.sin(Math.PI * v) * 0.96,
    })
    parts.push(translate(rotateY(feather, range(i, 64, 0, TAU)), [x, y + 0.004, z]))
  }
  return merge(...parts)
}

/** A skull and a long bone in the rubble by the threshold. */
function bones(): Mesh {
  const at: Vec3 = [0.82, FLOOR.top, -0.22]
  const cranium = translate(rotateY(ball(0.09, 6, 12, SKULL), -0.5), [0, 0.09, 0])
  const jaw = translate(
    rotateY(box([-0.07, 0, -0.06], [0.07, 0.05, 0.07], MARBLE), -0.5),
    [0.02, 0, 0.02],
  )
  const femur = translate(
    rotateY(
      rotateZ(cylinder(0.022, -0.19, 0.19, 6, MARBLE, { capBottom: MARBLE }), Math.PI / 2),
      0.9,
    ),
    [0.3, 0.022, 0.16],
  )
  const knob = (dx: number, dz: number) => translate(ball(0.035, 3, 6, MARBLE), [dx, 0.03, dz])
  return translate(merge(cranium, jaw, femur, knob(0.16, 0.05), knob(0.44, 0.27)), at)
}

/** Fallen blocks about the steps and by the stump. */
function rubble(): Mesh {
  const parts: Mesh[] = []
  const blocks: readonly (readonly [number, number, number, number, number, number, number])[] = [
    [3.9, FLOOR.top, -0.7, 0.3, 0.26, 0.3, -0.3],
    [4.4, FLOOR.top, 0.1, 0.5, 0.18, 0.34, 0.9],
    [2.75, 0.6, 0.55, 0.22, 0.14, 0.2, 1.4],
    [-2.2, FLOOR.top, -0.1, 0.4, 0.22, 0.3, 0.2],
    [-1.75, 0.3, 0.75, 0.26, 0.16, 0.22, -0.7],
  ]
  for (const [x, y, z, w, h, d, turn] of blocks) {
    parts.push(
      translate(rotateY(box([-w / 2, 0, -d / 2], [w / 2, h, d / 2], STONE), turn), [x, y, z]),
    )
  }
  // A capital that came down whole, on its side by the stump.
  const capital = translate(
    rotateY(
      rotateX(
        merge(
          tube(
            [
              { y: 0, radius: COLUMN.radius * 0.95 },
              { y: 0.16, radius: COLUMN.radius * 1.28 },
            ],
            10,
            STONE,
            { capBottom: STONE },
          ),
          box([-0.27, 0.16, -0.27], [0.27, 0.32, 0.27], STONE),
        ),
        Math.PI / 2,
      ),
      1.35,
    ),
    [4.5, FLOOR.top + 0.27, 0.2],
  )
  // A jar that rolled to where the angel kneels, on its side, its mouth to
  // the door; and a statue's forearm on the step, the hand still open.
  const jar = translate(
    rotateY(
      rotateZ(
        merge(
          tube(
            [
              { y: 0, radius: 0.05 },
              { y: 0.05, radius: 0.1 },
              { y: 0.22, radius: 0.17 },
              { y: 0.36, radius: 0.15 },
              { y: 0.44, radius: 0.07 },
              { y: 0.5, radius: 0.09 },
            ],
            10,
            JAR,
            { capTop: false, capBottom: STONE },
          ),
          strut([0, 0.34, 0.15], [0, 0.47, 0.1], 0.018, 5, STONE),
          strut([0, 0.34, -0.15], [0, 0.47, -0.1], 0.018, 5, STONE),
        ),
        Math.PI / 2 + 0.12,
      ),
      -0.55,
    ),
    [3.05, FLOOR.top + 0.16, -0.05],
  )
  const arm = merge(
    strut([3.15, 0.66, 0.4], [3.6, 0.66, 0.5], 0.058, 6, MARBLE, 0.9),
    translate(
      mapPoints(ball(0.07, 3, 6, MARBLE), ([x, y, z]) => [x * 1.15, y * 0.5, z]),
      [3.68, 0.64, 0.52],
    ),
    strut([3.72, 0.64, 0.49], [3.87, 0.63, 0.5], 0.017, 4, MARBLE),
    strut([3.72, 0.64, 0.55], [3.86, 0.63, 0.6], 0.017, 4, MARBLE),
  )
  return merge(...parts, capital, jar, arm)
}

/** A rose on the step by the broken halo, and petals blown about the floor. */
function roses(): Mesh {
  const bloom = translate(
    mapPoints(ball(0.055, 4, 8, ROSE), ([x, y, z]) => [x, y * 0.85, z]),
    [1.36, 0.6 + 0.05, 0.5],
  )
  const stem = strut([1.39, 0.615, 0.52], [1.7, 0.61, 0.6], 0.008, 4, STEM)
  const leaf = translate(
    rotateX(
      quad([-0.03, 0, 0], [0.03, 0, 0], [0.03, 0.07, 0], [-0.03, 0.07, 0], IVY),
      -Math.PI / 2,
    ),
    [1.55, 0.612, 0.56],
  )
  const parts = [bloom, stem, leaf]
  for (let i = 0; i < 9; i++) {
    const x = range(i, 111, 1.2, 2.7)
    const z = range(i, 112, -0.4, 1.0)
    const y = z < FLOOR.front ? FLOOR.top : z < FLOOR.front + 0.45 ? 0.6 : 0.3
    const petal = quad([-0.024, 0, 0], [0.024, 0, 0], [0.024, 0, 0.05], [-0.024, 0, 0.05], PETAL)
    parts.push(translate(rotateY(petal, range(i, 113, 0, TAU)), [x, y + 0.003, z]))
  }
  return merge(...parts)
}

/** Ivy up the near-left column and along the wall beside the door. */
function ivy(state: TempleState): Mesh {
  const parts: Mesh[] = []
  const leaf = (size: number) =>
    quad([-size / 2, 0, 0], [size / 2, 0, 0], [size / 2, size, 0], [-size / 2, size, 0], IVY)
  for (let i = 0; i < 30; i++) {
    const h = range(i, 71, 0.3, 3.2)
    const angle = 1.2 + h * 3.1 + range(i, 72, -0.4, 0.4)
    const r = COLUMN.radius + 0.03
    const sway = i % 3 === 0 ? 0.05 * state.draught : 0
    parts.push(
      translate(rotateY(rotateX(leaf(range(i, 73, 0.1, 0.17)), -0.5 + sway), -angle), [
        -COLUMN.x + Math.cos(angle) * r,
        FLOOR.top + h,
        COLUMN.z + Math.sin(angle) * r,
      ]),
    )
  }
  for (let i = 0; i < 16; i++) {
    const x = range(i, 74, -2.6, -1.0)
    const y = range(i, 75, FLOOR.top + 0.15, FLOOR.top + 1.2)
    const sway = i % 4 === 0 ? 0.06 * state.draught : 0
    parts.push(
      translate(rotateX(leaf(range(i, 76, 0.1, 0.16)), -0.25 + sway), [x, y, DOOR.z + 0.03]),
    )
  }
  // Tendrils hanging off the end of the cornice, beside the door, swinging
  // a little in the draught with a leaf every so often along them.
  const of = currentFit()
  const from = DOOR.foot + of.height + 0.24
  const strands: readonly (readonly [number, number])[] = [
    [of.width / 2 + 0.27, 0.72],
    [of.width / 2 + 0.35, 0.5],
    [of.width / 2 + 0.43, 0.94],
  ]
  strands.forEach(([x, len], s) => {
    const swing = 0.05 * state.draught * (1 + 0.3 * s)
    const z = DOOR.z + 0.18
    parts.push(
      quad(
        [x - 0.008, from, z],
        [x + 0.008, from, z],
        [x + 0.008 + swing * len, from - len, z],
        [x - 0.008 + swing * len, from - len, z],
        { ...STEM, doubleSided: true },
      ),
    )
    for (let k = 1; k * 0.14 < len; k++) {
      const side = k % 2 === 0 ? 1 : -1
      const y = from - k * 0.14
      const lx = x + swing * k * 0.14 + side * 0.035
      parts.push(
        translate(rotateX(rotateY(leaf(0.09), side * 0.5), -0.35 + 0.1 * state.draught), [
          lx,
          y - 0.06,
          z + 0.01,
        ]),
      )
    }
  })
  return merge(...parts)
}

/** A cobweb in the angle of the jamb's capital and the lintel, beside the door. */
function web(of: DoorFit): Mesh {
  const x0 = of.width / 2 + 0.22
  const top = DOOR.foot + of.height
  const z = DOOR.z + 0.15
  return quad(
    [x0, top - 0.26, z],
    [x0 + 0.24, top - 0.26, z],
    [x0 + 0.24, top, z],
    [x0, top, z],
    WEB,
  )
}

/**
 * A puddle on the floor in front of the angel, where the rain got in. What
 * it shows is worked out per pixel the way a mirror works: the moon is in it
 * wherever the eye's line to that pixel, reflected off the floor, meets the
 * moon; the rest of it is the sky. A drop falls into it now and then and the
 * rings run out from where it landed.
 */
function puddle(state: TempleState, frame: Frame): Mesh {
  const eye = currentEye()
  const moon = moonAt(currentFit(), eye)
  const y = FLOOR.top + 0.004
  // The moon in the floor's mirror, as a direction from the eye.
  const mx = moon.at[0] - eye[0]
  const my = 2 * FLOOR.top - moon.at[1] - eye[1]
  const mz = moon.at[2] - eye[2]
  const ml = Math.hypot(mx, my, mz)
  const cosMoon = Math.cos(Math.asin(Math.min(1, moon.radius / ml)))
  // Where that line crosses the floor: the puddle gathers about it, but
  // stays on the floor in front of the angel whatever the fit.
  const t = (eye[1] - FLOOR.top) / -my
  const cx = Math.min(Math.max(eye[0] + mx * t, ANGEL_AT[0] - 1.0), ANGEL_AT[0] - 0.3)
  const cz = Math.min(Math.max(eye[2] + mz * t, FLOOR.back + 1), FLOOR.front - 0.28)
  const w = 0.5
  const d = 0.27
  const dropX = cx - 0.12
  const dropZ = cz + 0.04
  const p = state.drip
  const ring = p > 0.1 && p < 0.78 ? ((p - 0.1) / 0.68) * 0.36 : -1
  const ringWidth = 0.028 - 0.016 * Math.max(0, (p - 0.1) / 0.68)
  const water = quad(
    [cx - w, y, cz - d],
    [cx + w, y, cz - d],
    [cx + w, y, cz + d],
    [cx - w, y, cz + d],
    {
      ramp: WATER_RAMP,
      emissive: true,
      doubleSided: true,
      cutout: (u, v) => {
        const a = Math.atan2(v - 0.5, u - 0.5)
        const edge = 0.82 + 0.12 * Math.sin(a * 3 + 1.1) + 0.06 * Math.sin(a * 7 + 0.4)
        return Math.hypot((u - 0.5) * 2, (v - 0.5) * 2) > edge
      },
      paint: (u, v) => {
        const px = cx - w + u * 2 * w
        const pz = cz - d + v * 2 * d
        const dx = px - eye[0]
        const dy = y - eye[1]
        const dz = pz - eye[2]
        const along = (dx * mx + dy * my + dz * mz) / (Math.hypot(dx, dy, dz) * ml)
        const moonlit = along > cosMoon
        if (ring > 0) {
          const from = Math.hypot(px - dropX, pz - dropZ)
          if (Math.abs(from - ring) < ringWidth) return moonlit ? 2 : 3
          if (ring > 0.09 && Math.abs(from - ring + 0.09) < ringWidth * 0.8) return moonlit ? 2 : 3
        }
        if (moonlit) {
          // Water is never still: the moon in it is broken along the ripples,
          // and its edge most of all.
          const streak = hash2(Math.floor(px * 30), Math.floor(pz * 90 + state.phase * 120))
          if (along < cosMoon + 0.2 * (1 - cosMoon)) return streak > 0.4 ? 3 : 2
          return streak > 0.85 ? 3 : 4
        }
        return hash2(Math.floor(u * 90), Math.floor(v * 50)) > 0.85 ? 2 : 1
      },
    },
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
  )
  if (p >= 0.1) return water
  // The drop itself, coming down out of the dark to where it will land.
  const fall = 1.7 * (1 - p / 0.1)
  return merge(
    water,
    billboard([dropX, y + fall, dropZ], 0.018, frame, { ramp: ["c5"], emissive: true }, 1.6),
  )
}

// ── the sky ─────────────────────────────────────────────────────────────

export interface Cloud {
  /** Offset from the moon's centre, in metres at the lintel's distance. */
  readonly dx: number
  readonly dy: number
  readonly w: number
  readonly h: number
}

/** How far a cloud travels over a pass, in the same units. */
const CLOUD_SPAN = 5.4

const CLOUDS: readonly { passes: number; offset: number; dy: number; w: number; h: number }[] = [
  { passes: 1, offset: 0.12, dy: 0.04, w: 1.5, h: 0.42 },
  { passes: 1, offset: 0.64, dy: -0.14, w: 1.9, h: 0.36 },
  { passes: 2, offset: 0.33, dy: 0.2, w: 1.1, h: 0.28 },
]

/**
 * Where the clouds are at a phase of the loop, relative to the moon: a whole
 * number of passes each, so the seam is invisible. The clock reads these too,
 * to dim the moonlight while one is across.
 */
export function cloudsAt(phase: number): readonly Cloud[] {
  return CLOUDS.map((c) => ({
    dx: ((phase * c.passes + c.offset) % 1) * CLOUD_SPAN - CLOUD_SPAN / 2,
    dy: c.dy,
    w: c.w,
    h: c.h,
  }))
}

/**
 * Far behind everything: the night sky, paling toward the horizon, with the
 * band of the galaxy low across the right of it — a dust of the faintest
 * tone, and more stars in it than out of it — and the stars coming and going.
 */
function sky(state: TempleState): Mesh {
  const z = -21
  const phase = state.phase
  return quad([-40, -3, z], [50, -3, z], [50, 24, z], [-40, 24, z], {
    ramp: ["d0", "m0", "m1", "m2", "m3", "c4", "c6"],
    emissive: true,
    paint: (u, v) => {
      const cu = Math.floor(u * 720)
      const cv = Math.floor(v * 300)
      const band = Math.abs(v - 0.36 - 0.3 * (u - 0.42)) < 0.04 + 0.015 * Math.sin(u * 37)
      const star = hash2(cu, cv)
      if (star > (band ? 0.992 : 0.9965)) {
        // Each star has its own moment in the loop when it fades.
        const blink = (phase * 2 + hash2(cu, cv + 7)) % 1
        if (blink < 0.12) return 4
        return star > 0.9992 ? 6 : 5
      }
      const glow = v < 0.2 ? 4 : v < 0.33 ? 3 : v < 0.5 ? 2 : v < 0.7 ? 1 : 0
      if (band && hash2(Math.floor(u * 900), Math.floor(v * 400)) > 0.68) return glow + 1
      return glow
    },
  })
}

/**
 * What is far off behind the fallen wall, only ever shapes against the sky:
 * cypresses on the rise, and further back a colonnade that has lost its roof.
 */
function farOff(): Mesh {
  const parts: Mesh[] = []
  // All to the right of the moon's line of sight, from any gate's eye.
  const trees: readonly (readonly [number, number, number])[] = [
    [7.3, -7.2, 5.4],
    [8.4, -8.6, 4.2],
    [9.8, -7.6, 6.0],
    [11.4, -8.4, 4.8],
    [12.6, -7.0, 5.6],
    [14.2, -8.0, 4.4],
  ]
  for (const [x, z, h] of trees) {
    parts.push(
      translate(
        tube(
          [
            { y: 0, radius: 0.1 },
            { y: 0.25, radius: 0.36 },
            { y: h * 0.5, radius: 0.44 },
            { y: h * 0.82, radius: 0.28 },
            { y: h, radius: 0.02 },
          ],
          6,
          SILHOUETTE,
          { capTop: false, capBottom: false },
        ),
        [x, 0, z],
      ),
    )
  }
  const column = (x: number, h: number) =>
    translate(cylinder(0.22, 0, h, 6, SILHOUETTE, { capTop: SILHOUETTE }), [x, 0, -11])
  parts.push(
    column(9.6, 3.6),
    column(10.9, 3.6),
    column(12.2, 2.4),
    column(13.5, 3.6),
    box([9.3, 3.6, -11.25], [11.2, 3.95, -10.75], SILHOUETTE),
  )
  return merge(...parts)
}

/**
 * A flock far off along the horizon, once a loop: seven birds in a vee,
 * each beating its own time, right to left across the sky.
 */
function flock(state: TempleState, frame: Frame): Mesh {
  if (state.flock < 0) return { points: [], tris: [] }
  const parts: Mesh[] = []
  for (let i = 0; i < 7; i++) {
    const rank = Math.ceil(i / 2)
    const side = i === 0 ? 0 : i % 2 === 1 ? 1 : -1
    const x = 15 - state.flock * 19 + rank * 0.55
    const y = 6.4 + 0.4 * Math.sin(state.flock * 5) - rank * 0.3 + side * 0.08
    const beat = Math.sin(state.seconds * 14 + i * 1.7)
    parts.push(
      billboard([x, y, -12], 0.2, frame, {
        ...FAR_BIRD,
        cutout: (u, v) => {
          const wing = Math.abs(u - 0.5) * 2
          const spine = 0.5 + beat * 0.35 * wing
          return Math.abs(v - spine) > 0.13 - 0.05 * wing
        },
      }),
    )
  }
  return merge(...parts)
}

/**
 * Where the moon is: on the ray from the eye through a point over the fallen
 * wall to the right of the door, so it sits in the same place in the picture
 * — clear of the columns, over the angel's wing — whatever the gate's shape.
 */
export function moonAt(_of: DoorFit, from: Vec3): { at: Vec3; radius: number } {
  // Just high enough that the floor's mirror of it lands in the puddle, and
  // far enough left of the far columns and the wing's tips to stay whole.
  const overWall: Vec3 = [DOOR.cx + 1.9, FLOOR.top + 1.46, DOOR.z]
  const d: Vec3 = [overWall[0] - from[0], overWall[1] - from[1], overWall[2] - from[2]]
  const wall = Math.hypot(d[0], d[1], d[2])
  const far = 17
  const scale = far / wall
  return {
    at: [from[0] + d[0] * scale, from[1] + d[1] * scale, from[2] + d[2] * scale],
    radius: 0.27 * scale,
  }
}

/** A camera-facing rectangle at `at`: `r` to each side, `r · aspect` up and down. */
function billboard(
  at: Vec3,
  r: number,
  frame: Frame,
  material: Material,
  aspect = 1,
  turn = 0,
): Mesh {
  const [rx, ry, rz] = frame.right
  const [ux, uy, uz] = frame.up
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  const corner = (sx: number, sy: number): Vec3 => {
    const ax = (sx * c - sy * aspect * s) * r
    const ay = (sx * s + sy * aspect * c) * r
    return [at[0] + rx * ax + ux * ay, at[1] + ry * ax + uy * ay, at[2] + rz * ax + uz * ay]
  }
  return quad(corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1), material)
}

const MOON: Material = {
  ramp: ["c4", "c5", "c6"],
  emissive: true,
  cutout: (u, v) => Math.hypot(u - 0.5, v - 0.5) > 0.5,
  // Seas: a few soft dark shapes with ragged edges, and a bright limb.
  paint: (u, v) => {
    const r = Math.hypot(u - 0.5, v - 0.5)
    if (r > 0.44) return 2
    const grain = hash2(Math.floor(u * 48), Math.floor(v * 48))
    const edge = 1 - 0.3 * grain
    const sea =
      Math.hypot((u - 0.4) / 0.17, (v - 0.58) / 0.12) < edge ||
      Math.hypot((u - 0.54) / 0.12, (v - 0.66) / 0.09) < edge ||
      Math.hypot((u - 0.62) / 0.1, (v - 0.42) / 0.11) < edge ||
      Math.hypot((u - 0.35) / 0.07, (v - 0.4) / 0.06) < edge
    if (sea) return grain > 0.55 ? 0 : 1
    return hash2(Math.floor(u * 40), Math.floor(v * 40)) > 0.95 ? 1 : 2
  },
}
const HALO: Material = {
  ramp: ["m1", "m2", "m3"],
  emissive: true,
  stipple: 0.3,
  cutout: (u, v) => Math.hypot(u - 0.5, v - 0.5) > 0.5,
  paint: (u, v) => {
    const r = Math.hypot(u - 0.5, v - 0.5)
    return r < 0.22 ? 2 : r < 0.36 ? 1 : 0.4
  },
}
const CLOUD: Material = {
  ramp: ["d0", "m0", "m1"],
  emissive: true,
  doubleSided: true,
  stipple: 0.78,
  cutout: (u, v) => {
    const lobe = Math.sin(u * Math.PI) * (0.55 + 0.45 * Math.sin(u * 9.1 + 1.2) ** 2)
    return Math.abs(v - 0.5) > 0.5 * lobe
  },
  paint: () => 1,
}

function moon(state: TempleState, frame: Frame): Mesh {
  const { at, radius } = moonAt(currentFit(), currentEye())
  const scale = radius / 0.27
  // The halo a little behind the disc, or the two fight for the same depth
  // and the halo's stipple gets into the moon.
  const behind: Vec3 = [
    at[0] + frame.forward[0] * 0.6,
    at[1] + frame.forward[1] * 0.6,
    at[2] + frame.forward[2] * 0.6,
  ]
  const parts = [billboard(behind, radius * 3.2, frame, HALO), billboard(at, radius, frame, MOON)]
  for (const cloud of cloudsAt(state.phase)) {
    const centre: Vec3 = [
      at[0] + frame.right[0] * cloud.dx * scale + frame.up[0] * cloud.dy * scale,
      at[1] + frame.right[1] * cloud.dx * scale + frame.up[1] * cloud.dy * scale,
      at[2] + frame.right[2] * cloud.dx * scale + frame.up[2] * cloud.dy * scale,
    ]
    // A touch nearer than the moon, so it is the cloud that wins.
    const nearer: Vec3 = [
      centre[0] - frame.forward[0] * 0.5,
      centre[1] - frame.forward[1] * 0.5,
      centre[2] - frame.forward[2] * 0.5,
    ]
    parts.push(billboard(nearer, (cloud.w / 2) * scale, frame, CLOUD, cloud.h / cloud.w))
  }
  // Three bats across the moon, one behind the other, beating as they go.
  if (state.bats >= 0) {
    const p = state.bats
    for (let i = 0; i < 3; i++) {
      const lag = i * 0.09
      const q = p - lag
      if (q < 0 || q > 1) continue
      const dx = (q * 2 - 1) * 3.2 * scale
      const dy = (0.35 * Math.sin(q * 6.3 + i) + 0.22 * i - 0.2) * scale
      const beat = 0.55 + 0.45 * Math.abs(Math.sin(state.seconds * 22 + i * 2))
      const centre: Vec3 = [
        at[0] + frame.right[0] * dx + frame.up[0] * dy - frame.forward[0] * 1.2,
        at[1] + frame.right[1] * dx + frame.up[1] * dy - frame.forward[1] * 1.2,
        at[2] + frame.right[2] * dx + frame.up[2] * dy - frame.forward[2] * 1.2,
      ]
      parts.push(billboard(centre, 0.19 * scale, frame, BAT, 0.5 * beat))
    }
  }
  // A star falling, once a loop: high over the moon, right to left, into the dark between the columns.
  if (state.star >= 0) {
    const p = state.star
    const dx = (0.2 - p * 0.8) * scale
    const dy = (0.95 - p * 0.65) * scale
    const centre: Vec3 = [
      at[0] + frame.right[0] * dx + frame.up[0] * dy,
      at[1] + frame.right[1] * dx + frame.up[1] * dy,
      at[2] + frame.right[2] * dx + frame.up[2] * dy,
    ]
    const fade = p < 0.2 ? p / 0.2 : p > 0.7 ? (1 - p) / 0.3 : 1
    parts.push(billboard(centre, 0.55 * scale, frame, { ...STAR, stipple: 0.95 * fade }, 0.1, -2.4))
  }
  return merge(...parts)
}

// ── what moves ──────────────────────────────────────────────────────────

/** Fog along the floor: pale, see-through, drifting right and fading at each end of its run. */
function fog(state: TempleState, frame: Frame): Mesh {
  const parts: Mesh[] = []
  for (let i = 0; i < 14; i++) {
    const passes = 1 + (i % 2)
    const f = (state.phase * passes + hash2(i, 81)) % 1
    const x = 1.15 + f * 5.2 + 0.2 * Math.sin(f * TAU + i)
    const y = range(i, 82, 0.55, 1.25) + 0.04 * Math.sin(state.phase * TAU * 2 + i)
    const z = range(i, 83, -1.6, 1.7)
    const stipple = 0.34 * Math.sin(Math.PI * f) * (0.6 + 0.4 * hash(i + 90))
    if (stipple < 0.02) continue
    parts.push(
      billboard(
        [x, y, z],
        range(i, 84, 0.6, 1.0),
        frame,
        {
          ramp: ["m2", "m3", "m4"],
          emissive: true,
          doubleSided: true,
          stipple,
          // Thinning toward its edge, so it has no outline.
          cutout: (u, v) => {
            const r = Math.hypot((u - 0.5) * 1.1, (v - 0.5) * 2.2) * 2
            return r > 1 || hash2(Math.floor(u * 64), Math.floor(v * 32) + i) < r * r * 0.9
          },
          paint: (_u, v) => (v < 0.5 ? 2 : 1),
        },
        0.32,
      ),
    )
  }
  // A little on the far side of the door too, for the wide gates that see it.
  for (let i = 0; i < 4; i++) {
    const f = (state.phase + hash2(i, 85)) % 1
    const stipple = 0.22 * Math.sin(Math.PI * f)
    if (stipple < 0.02) continue
    parts.push(
      billboard(
        [-1.7 - f * 2.4, range(i, 86, 0.6, 1.1), range(i, 87, -1.4, 0.8)],
        0.8,
        frame,
        {
          ramp: ["m1", "m2", "m3"],
          emissive: true,
          doubleSided: true,
          stipple,
          cutout: (u, v) => {
            const r = Math.hypot((u - 0.5) * 1.1, (v - 0.5) * 2.2) * 2
            return r > 1 || hash2(Math.floor(u * 64), Math.floor(v * 32) + i) < r * r * 0.9
          },
          paint: () => 1,
        },
        0.32,
      ),
    )
  }
  return merge(...parts)
}

/** Feathers coming down out of the dark, turning as they fall. */
function fallingFeathers(state: TempleState, frame: Frame): Mesh {
  const parts: Mesh[] = []
  for (let i = 0; i < 11; i++) {
    const passes = 1 + (i % 2)
    const f = (state.phase * passes + hash2(i, 91)) % 1
    const x0 = range(i, 92, 1.3, 4.4)
    const x = x0 + 0.3 * Math.sin(f * TAU * 2.2 + i) * (0.4 + f)
    const y = 4.6 - f * 3.5
    const z = range(i, 93, -1.2, 1.4)
    const turn = 0.7 * Math.sin(f * TAU * 3 + i * 1.3) + range(i, 94, -0.5, 0.5)
    const fade = f < 0.12 ? f / 0.12 : f > 0.85 ? (1 - f) / 0.15 : 1
    if (fade < 0.05) continue
    parts.push(billboard([x, y, z], 0.085, frame, { ...FEATHER, stipple: 0.95 * fade }, 0.34, turn))
  }
  // And a few petals with them, smaller, slower, and the one colour.
  for (let i = 0; i < 5; i++) {
    const f = (state.phase + hash2(i, 121)) % 1
    const x = range(i, 122, 1.5, 3.4) + 0.25 * Math.sin(f * TAU * 1.7 + i)
    const y = 3.9 - f * 2.9
    const z = range(i, 123, -0.9, 1.2)
    const turn = 0.9 * Math.sin(f * TAU * 2.4 + i)
    const fade = f < 0.15 ? f / 0.15 : f > 0.85 ? (1 - f) / 0.15 : 1
    if (fade < 0.05) continue
    parts.push(billboard([x, y, z], 0.03, frame, { ...PETAL, stipple: 0.95 * fade }, 0.85, turn))
  }
  return merge(...parts)
}

// ── assembly ────────────────────────────────────────────────────────────

let cached: { of: DoorFit; mesh: Mesh } | null = null

/** Everything that never changes, built once — and again only if the door is refitted. */
function staticRoom(): Mesh {
  const of = currentFit()
  if (cached && cached.of.width === of.width && cached.of.height === of.height) {
    return cached.mesh
  }
  const mesh = merge(
    ground(),
    walls(of),
    doorway(of),
    web(of),
    columns(),
    farOff(),
    shedFeathers(),
    bones(),
    rubble(),
    roses(),
    blood(of),
    relics(),
  )
  cached = { of, mesh }
  return mesh
}

export function buildScene(state: TempleState, frame: Frame): Mesh[] {
  return [
    staticRoom(),
    theVoid(currentFit(), state),
    sky(state),
    angel(state),
    raven(state, currentFit()),
    grass(state),
    moon(state, frame),
    ivy(state),
    puddle(state, frame),
    flock(state, frame),
    fog(state, frame),
    fallingFeathers(state, frame),
  ]
}

/** Used by the tests that check the room holds together. */
export const SCENE = { ROOM, FLOOR, DOOR, COLUMN, ANGEL_AT, SHOULDER, STUMP } as const
