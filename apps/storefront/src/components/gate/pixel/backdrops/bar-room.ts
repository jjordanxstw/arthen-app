/**
 * The bar, an hour before closing.
 *
 * A table under a low lamp with two empty bottles, an ashtray with something
 * still going in it, a shot glass and a packet; the room behind in the dark —
 * a chequered floor, panelled walls, an arcade machine glowing to itself and a
 * pool table nobody is playing on. It is built as real geometry in metres and
 * rendered in perspective, so the table recedes, the bottles are round, and the
 * whole thing turns properly when the camera drifts.
 *
 * World space: x right, y up with the floor at 0, z toward the viewer. The
 * camera sits at the near edge of the table, which therefore runs off the
 * bottom of the frame — the near-plane clip in the renderer is there for
 * exactly that.
 *
 * The static half of the room is built once and kept; only what moves —
 * the smoke, the ember, what is on the arcade screen — is rebuilt per frame.
 *
 * The clock, the camera and the lights that go with this room are its
 * neighbour, `bar.ts`; this file is only its geometry.
 */

import {
  ball,
  box,
  cylinder,
  type Mesh,
  merge,
  plane,
  quad,
  rotateX,
  rotateY,
  rotateZ,
  translate,
  tube,
  type Vec3,
} from "../gfx/mesh"
import type { Frame, Material } from "../gfx/render"
import { hash2 } from "../rng"
import type { BarState } from "./bar"

// ── materials ───────────────────────────────────────────────────────────

const OAK: Material = {
  ramp: ["w1", "w2", "w3", "w4", "w5", "w6"],
  ambient: 0.24,
  spread: 0.5,
  // Planks running away from the lens, with the join between them darker and
  // a slow grain along each one.
  texture: (u, v) => {
    const plank = Math.abs(((u * 1.7) % 1) - 0.5)
    const grain = Math.sin(v * 5.5 + Math.floor(u * 1.7) * 2.3)
    return (plank > 0.46 ? -1.1 : 0) + (grain > 0.55 ? -0.35 : 0)
  },
}
const OAK_EDGE: Material = { ramp: ["w0", "w1", "w2", "w3", "w4"], ambient: 0.25, spread: 0.5 }
const PANEL: Material = { ramp: ["r0", "r1", "r2", "r3", "r4"], ambient: 0.62, spread: 1.1 }
const IRON: Material = { ramp: ["d0", "d1", "d2", "d3", "d4", "d5"], ambient: 0.3, spread: 0.9 }
const GLASS: Material = {
  ramp: ["a0", "a1", "a2", "a3", "a4", "a5"],
  ambient: 0.2,
  spread: 0.62,
}
const BEER: Material = { ramp: ["a1", "a2", "a3", "a4", "a5", "a6"], ambient: 0.35, spread: 0.6 }
const PAPER: Material = {
  ramp: ["c0", "c1", "c2", "c3", "c4", "c5", "c6"],
  ambient: 0.3,
  spread: 0.68,
}
const PORCELAIN: Material = {
  ramp: ["c0", "c1", "c2", "c3", "c4", "c5"],
  ambient: 0.26,
  spread: 0.6,
}
const FELT: Material = { ramp: ["f0", "f1", "f2", "f3", "f4"], ambient: 0.4, spread: 1.1 }
const CUE_WOOD: Material = { ramp: ["w0", "w1", "w2", "w3"], ambient: 0.34, spread: 0.9 }
const RED_BALL: Material = { ramp: ["a1", "a2", "s4", "a6"], ambient: 0.3, spread: 0.7 }
const PALE_BALL: Material = { ramp: ["c1", "c2", "c4", "c6"], ambient: 0.3, spread: 0.7 }
const BLUE_BALL: Material = { ramp: ["d1", "s0", "s1", "s2"], ambient: 0.3, spread: 0.7 }
const LAMP_SHADE: Material = { ramp: ["d1", "d2", "d3", "d4"], ambient: 0.2, spread: 0.5 }
const LAMP_GLOW: Material = { ramp: ["a5", "a6", "a7"], emissive: true }
const MARQUEE: Material = { ramp: ["a3", "a5", "a7"], emissive: true }
const EMBER: Material = { ramp: ["e0", "e1", "e2"], emissive: true }

/** The chequered floor: one quad, its tiles picked per pixel. */
const TILE = 0.3
const FLOOR: Material = {
  ramp: ["d0", "d1", "d2", "d3", "c0", "c1", "c2", "c3", "c4"],
  ambient: 0.06,
  spread: 0.42,
  texture: (u, v) => {
    const dark = (Math.floor(u / TILE) + Math.floor(v / TILE)) % 2 === 0
    return dark ? 0.2 : 3.3
  },
}

/** A bottle's paper band: pale, with the darker printing across its middle. */
const LABEL: Material = {
  ramp: ["c0", "c1", "c2", "c3", "c4", "c5", "c6"],
  ambient: 0.3,
  spread: 0.66,
  texture: (_u, v) => (v > 0.34 && v < 0.52 ? -3.2 : v > 0.62 && v < 0.7 ? -2.4 : 0),
}

/** Smoke: a pale tone written through a stipple, so it is see-through. */
function smokeMaterial(stipple: number, step: number): Material {
  return {
    ramp: ["d2", "d4", "c0", "c1", "c2"],
    emissive: true,
    doubleSided: true,
    stipple,
    paint: () => step,
  }
}

/**
 * What is on the arcade screen. A tiny abstract game — a starfield, two rows
 * of invaders that shuffle sideways, a ship, and a score line — drawn straight
 * into ramp steps. It only has to look like something is happening on it.
 */
function screenMaterial(anim: BarState): Material {
  const step = anim.screenFrame
  const shuffle = ((step >> 1) % 6) - 3
  return {
    ramp: ["d0", "s0", "s1", "s2", "s3", "s4", "s5"],
    emissive: true,
    paint: (u, v) => {
      // A dark screen with a scanline every other row.
      const row = Math.floor(v * 24)
      const col = Math.floor(u * 32)
      if (v > 0.9) return col % 3 === 0 ? 6 : 1 // the score line
      if (v > 0.28 && v < 0.62) {
        const gx = col + shuffle
        if (row % 4 !== 0 && gx % 4 !== 0 && gx > 3 && gx < 29) {
          return row < 12 ? 4 : 3
        }
      }
      if (v < 0.18 && Math.abs(col - (16 + Math.round(3 * Math.sin(step * 0.4)))) < 3) return 2
      if (hash2(col, row + step * 7) > 0.985) return 5
      return row % 2 === 0 ? 0 : 1
    },
  }
}

// ── the room ────────────────────────────────────────────────────────────

const ROOM = { back: -4.6, front: 2.4, left: -4.4, right: 4.4, ceiling: 2.75 } as const

function room(): Mesh {
  const floor = plane([ROOM.left, ROOM.back], [ROOM.right, ROOM.front], 0, [11, 9], FLOOR)
  const back = quad(
    [ROOM.left, 0, ROOM.back],
    [ROOM.left, ROOM.ceiling, ROOM.back],
    [ROOM.right, ROOM.ceiling, ROOM.back],
    [ROOM.right, 0, ROOM.back],
    PANEL,
  )
  const left = quad(
    [ROOM.left, 0, ROOM.front],
    [ROOM.left, 0, ROOM.back],
    [ROOM.left, ROOM.ceiling, ROOM.back],
    [ROOM.left, ROOM.ceiling, ROOM.front],
    PANEL,
  )
  const right = quad(
    [ROOM.right, 0, ROOM.back],
    [ROOM.right, 0, ROOM.front],
    [ROOM.right, ROOM.ceiling, ROOM.front],
    [ROOM.right, ROOM.ceiling, ROOM.back],
    PANEL,
  )
  // A dado rail and skirting, so the wall is not one flat field.
  const rail = box([ROOM.left, 1.02, ROOM.back], [ROOM.right, 1.09, ROOM.back + 0.05], OAK_EDGE)
  const skirt = box([ROOM.left, 0, ROOM.back], [ROOM.right, 0.12, ROOM.back + 0.04], OAK_EDGE)
  return merge(floor, back, left, right, rail, skirt)
}

/**
 * A beer sign on the back wall: the room's second light, and the only other
 * warm thing in it. Emissive, so the lamp's falloff cannot reach it.
 */
function sign(x: number, y: number): Mesh {
  const z = ROOM.back + 0.07
  const w = 0.46
  const h = 0.3
  return merge(
    box(
      [x - w / 2 - 0.03, y - h / 2 - 0.03, ROOM.back + 0.02],
      [x + w / 2 + 0.03, y + h / 2 + 0.03, z],
      IRON,
    ),
    quad(
      [x - w / 2, y - h / 2, z + 0.01],
      [x + w / 2, y - h / 2, z + 0.01],
      [x + w / 2, y + h / 2, z + 0.01],
      [x - w / 2, y + h / 2, z + 0.01],
      {
        ramp: ["r1", "a1", "a3", "s4", "a5", "a7"],
        emissive: true,
        // A border, a word across the middle, and the dark glass between.
        paint: (u, v) => {
          const edge = u < 0.07 || u > 0.93 || v < 0.1 || v > 0.9
          if (edge) return 3
          if (v > 0.38 && v < 0.62) return Math.floor(u * 13) % 2 === 0 ? 5 : 4
          if (v > 0.2 && v < 0.3) return 2
          return 0
        },
      },
    ),
  )
}

/** A framed picture on the back wall — something for the eye to catch. */
function picture(x: number, y: number, w: number, h: number): Mesh {
  const z = ROOM.back + 0.06
  return merge(
    box([x - w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z + 0.03], OAK_EDGE),
    quad(
      [x - w / 2 + 0.04, y - h / 2 + 0.04, z + 0.031],
      [x + w / 2 - 0.04, y - h / 2 + 0.04, z + 0.031],
      [x + w / 2 - 0.04, y + h / 2 - 0.04, z + 0.031],
      [x - w / 2 + 0.04, y + h / 2 - 0.04, z + 0.031],
      { ramp: ["d1", "d2", "d3", "w2"], ambient: 0.3, spread: 0.4 },
    ),
  )
}

// ── the table and what is on it ─────────────────────────────────────────

const TABLE = { top: 0.76, back: -0.62, front: 1.15, left: -1.35, right: 1.35 } as const

function table(): Mesh {
  const slab = box(
    [TABLE.left, TABLE.top - 0.045, TABLE.back],
    [TABLE.right, TABLE.top - 0.004, TABLE.front],
    OAK_EDGE,
  )
  // Cut into patches so the lamp actually pools on it.
  const top = plane([TABLE.left, TABLE.back], [TABLE.right, TABLE.front], TABLE.top, [8, 7], OAK)
  const apron = box(
    [TABLE.left + 0.04, TABLE.top - 0.16, TABLE.back + 0.04],
    [TABLE.right - 0.04, TABLE.top - 0.045, TABLE.front - 0.04],
    { ramp: ["w0", "w1", "w2"], ambient: 0.2, spread: 0.35 },
  )
  return merge(slab, top, apron)
}

/** A long-necked bottle: body, shoulder, neck, cap, and a paper band. */
function bottle(at: Vec3, turn: number): Mesh {
  const glass = tube(
    [
      { y: 0, radius: 0.034 },
      { y: 0.015, radius: 0.036 },
      { y: 0.135, radius: 0.036 },
      { y: 0.185, radius: 0.014 },
      { y: 0.245, radius: 0.0125 },
      { y: 0.255, radius: 0.0145 },
    ],
    10,
    GLASS,
    { capTop: { ramp: ["d1", "d2", "d3"], ambient: 0.3, spread: 0.4 } },
  )
  const label = tube(
    [
      { y: 0.042, radius: 0.0368 },
      { y: 0.112, radius: 0.0368 },
    ],
    10,
    LABEL,
    { capTop: false },
  )
  return translate(rotateY(merge(glass, label), turn), at)
}

/** A shallow octagonal ashtray with a cigarette resting in it. */
function ashtray(at: Vec3, anim: BarState): Mesh {
  const dish = tube(
    [
      { y: 0, radius: 0.062 },
      { y: 0.008, radius: 0.072 },
      { y: 0.03, radius: 0.086 },
    ],
    8,
    PORCELAIN,
    { capTop: false, capBottom: false },
  )
  const inside = tube(
    [
      { y: 0.03, radius: 0.086 },
      { y: 0.012, radius: 0.05 },
    ],
    8,
    { ...PORCELAIN, ambient: 0.14, spread: 0.4, doubleSided: true },
    { capTop: { ramp: ["d1", "d2", "d3", "c0"], ambient: 0.24, spread: 0.4 } },
  )
  // The cigarette, lying across the near rim with its lit end out over the edge.
  const stick = translate(
    rotateY(rotateZ(cylinder(0.0042, -0.05, 0.062, 6, PAPER), Math.PI / 2 - 0.16), -0.5),
    [0.012, 0.036, 0.006],
  )
  const filter = translate(
    rotateY(
      rotateZ(
        cylinder(0.0044, -0.075, -0.05, 6, { ...PAPER, ramp: ["w1", "w2", "w3", "w4"] }),
        Math.PI / 2 - 0.16,
      ),
      -0.5,
    ),
    [0.012, 0.036, 0.006],
  )
  const lit = translate(
    rotateY(
      rotateZ(cylinder(0.0046 + 0.0016 * anim.ember, 0.062, 0.069, 6, EMBER), Math.PI / 2 - 0.16),
      -0.5,
    ),
    [0.012, 0.036, 0.006],
  )
  return translate(merge(dish, inside, stick, filter, lit), at)
}

/** A squat glass with an inch left in it. */
function shotGlass(at: Vec3): Mesh {
  const walls = tube(
    [
      { y: 0, radius: 0.027 },
      { y: 0.012, radius: 0.028 },
      { y: 0.062, radius: 0.031 },
    ],
    9,
    { ...GLASS, stipple: 0.62, doubleSided: true, ambient: 0.28, spread: 0.62 },
    { capTop: false },
  )
  const liquid = cylinder(0.026, 0.006, 0.026, 9, BEER)
  return translate(merge(walls, liquid), at)
}

/** A soft packet, lid open, with two cigarettes standing out of it. */
function packet(at: Vec3, turn: number): Mesh {
  const printed: Material = {
    ...PAPER,
    ramp: ["c0", "c1", "c2", "s4", "c5", "c6"],
    texture: (_u, v) => (v > 0.6 && v < 0.88 ? 2.4 : 0),
  }
  const body = box([-0.028, 0, -0.011], [0.028, 0.082, 0.011], PAPER, {
    north: printed,
    south: printed,
    east: printed,
    west: printed,
  })
  const lid = translate(
    rotateX(box([-0.028, 0, -0.011], [0.028, 0.03, 0.011], PAPER), -0.5),
    [0, 0.082, -0.006],
  )
  const smokes = merge(
    translate(cylinder(0.0042, 0.06, 0.108, 6, PAPER), [-0.011, 0, 0.002]),
    translate(cylinder(0.0042, 0.06, 0.098, 6, PAPER), [0.006, 0, -0.004]),
  )
  return translate(rotateY(merge(body, lid, smokes), turn), at)
}

/** The smoke: camera-facing quads, thinning as they rise. */
function smoke(from: Vec3, anim: BarState, frame: Frame): Mesh {
  const parts: Mesh[] = []
  const count = 16
  const top = 0.36
  for (let i = 0; i < count; i++) {
    const u = i / (count - 1)
    const y = from[1] + top * u
    const sway =
      0.05 * u * u * Math.sin(anim.smokePhase - u * 3.1) +
      0.03 * u * Math.sin(anim.smokePhase * 1.7 - u * 6.2 + 1.1)
    const cx = from[0] + sway + 0.05 * u
    const cz = from[2] + 0.035 * u * Math.sin(anim.smokePhase * 0.8 - u * 2.4)
    const r = (0.005 + 0.038 * u * (1 - 0.35 * u)) * (0.8 + 0.35 * anim.smoke)
    // Fewer and fewer pixels survive as it goes, so it dissolves upward.
    const stipple = (0.34 - 0.28 * u) * (0.5 + 0.6 * anim.smoke)
    if (stipple <= 0.03) continue
    const step = u < 0.3 ? 4 : u < 0.6 ? 3 : 2
    const [rx, ry, rz] = frame.right
    const [ux, uy, uz] = frame.up
    const corner = (sx: number, sy: number): Vec3 => [
      cx + rx * sx * r + ux * sy * r,
      y + ry * sx * r + uy * sy * r,
      cz + rz * sx * r + uz * sy * r,
    ]
    parts.push(
      quad(
        corner(-1, -1),
        corner(1, -1),
        corner(1, 1),
        corner(-1, 1),
        smokeMaterial(stipple, step),
      ),
    )
  }
  return merge(...parts)
}

// ── the room's furniture ────────────────────────────────────────────────

/** The pool table: felt, rails, legs, and a few balls left on it. */
function poolTable(): Mesh {
  const felt = box([-0.78, 0.72, -0.42], [0.78, 0.76, 0.42], CUE_WOOD, { top: FELT })
  const rails = merge(
    box([-0.86, 0.74, -0.5], [0.86, 0.81, -0.42], CUE_WOOD),
    box([-0.86, 0.74, 0.42], [0.86, 0.81, 0.5], CUE_WOOD),
    box([-0.86, 0.74, -0.5], [-0.78, 0.81, 0.5], CUE_WOOD),
    box([0.78, 0.74, -0.5], [0.86, 0.81, 0.5], CUE_WOOD),
  )
  const body = box([-0.8, 0.5, -0.44], [0.8, 0.72, 0.44], CUE_WOOD)
  const legs = merge(
    box([-0.78, 0, -0.42], [-0.66, 0.5, -0.3], CUE_WOOD),
    box([0.66, 0, -0.42], [0.78, 0.5, -0.3], CUE_WOOD),
    box([-0.78, 0, 0.3], [-0.66, 0.5, 0.42], CUE_WOOD),
    box([0.66, 0, 0.3], [0.78, 0.5, 0.42], CUE_WOOD),
  )
  const colours = [RED_BALL, PALE_BALL, BLUE_BALL, RED_BALL, PALE_BALL, BLUE_BALL, RED_BALL]
  const balls: Mesh[] = []
  for (let i = 0; i < colours.length; i++) {
    const material = colours[i] ?? PALE_BALL
    const x = -0.1 + (i % 4) * 0.06 - Math.floor(i / 4) * 0.03
    const z = -0.08 + Math.floor(i / 4) * 0.055 + (i % 2) * 0.03
    balls.push(translate(ball(0.028, 5, 8, material), [x, 0.788, z]))
  }
  balls.push(translate(ball(0.028, 5, 8, PALE_BALL), [0.42, 0.788, 0.12]))
  return merge(felt, rails, body, legs, ...balls)
}

/** The lamp over the table: a shade just in frame, and the light under it. */
function lamp(): Mesh {
  const shade = tube(
    [
      { y: 0, radius: 0.17 },
      { y: 0.13, radius: 0.05 },
    ],
    10,
    LAMP_SHADE,
    { capTop: false, capBottom: false },
  )
  const inside = tube(
    [
      { y: 0.005, radius: 0.165 },
      { y: 0.13, radius: 0.05 },
    ],
    10,
    LAMP_GLOW,
    { capTop: false, capBottom: false },
  )
  const bulb = translate(ball(0.03, 4, 6, LAMP_GLOW), [0, 0.05, 0])
  const flex = cylinder(0.006, 0.13, 1.1, 4, IRON)
  return translate(
    merge(
      {
        ...inside,
        tris: inside.tris.map((t) => ({ ...t, material: { ...LAMP_GLOW, doubleSided: true } })),
      },
      shade,
      bulb,
      flex,
    ),
    [0.1, 1.62, -0.55],
  )
}

// ── assembly ────────────────────────────────────────────────────────────

let cached: Mesh | null = null

/** Everything that never changes, built once. */
function staticRoom(): Mesh {
  if (cached) return cached
  cached = merge(
    room(),
    picture(-2.35, 1.68, 0.5, 0.66),
    sign(1.98, 1.5),
    translate(rotateY(arcadeShell(), 0.28), [-1.15, 0, -3.35]),
    translate(rotateY(poolTable(), -0.34), [1.35, 0, -3.3]),
    table(),
    bottle([-0.3, TABLE.top, -0.04], 0.4),
    bottle([-0.14, TABLE.top, -0.26], -0.9),
    shotGlass([-0.5, TABLE.top, -0.06]),
    packet([0.42, TABLE.top, -0.16], -0.42),
    lamp(),
  )
  return cached
}

/** The cabinet without its screen, which is redrawn every frame. */
function arcadeShell(): Mesh {
  // The cabinet is hollow at the front from the control panel up, so the
  // screen has somewhere to sit and is not swallowed by its own case.
  const back = box([-0.34, 0, -0.34], [0.34, 1.62, -0.1], IRON)
  const sideL = box([-0.34, 0, -0.34], [-0.24, 1.62, 0.3], IRON)
  const sideR = box([0.24, 0, -0.34], [0.34, 1.62, 0.3], IRON)
  const below = box([-0.34, 0, -0.34], [0.34, 0.94, 0.3], IRON)
  const above = box([-0.34, 1.5, -0.34], [0.34, 1.62, 0.3], IRON)
  const hood = box([-0.36, 1.62, -0.34], [0.36, 1.78, 0.16], IRON)
  const marquee = quad(
    [-0.3, 1.64, 0.17],
    [0.3, 1.64, 0.17],
    [0.3, 1.76, 0.17],
    [-0.3, 1.76, 0.17],
    MARQUEE,
  )
  const panel = translate(
    rotateX(box([-0.3, -0.02, -0.11], [0.3, 0.02, 0.11], IRON), 0.55),
    [0, 0.94, 0.24],
  )
  const buttons = merge(
    translate(
      cylinder(0.02, 0, 0.014, 6, { ramp: ["s4", "s4", "s5"], emissive: true }),
      [0.09, 0.96, 0.29],
    ),
    translate(
      cylinder(0.02, 0, 0.014, 6, { ramp: ["s1", "s1", "s2"], emissive: true }),
      [0.16, 0.96, 0.29],
    ),
  )
  return merge(back, sideL, sideR, below, above, hood, marquee, panel, buttons)
}

/** Where the cigarette's lit end is, in world space — the smoke starts here. */
const ASHTRAY_AT: Vec3 = [0.16, TABLE.top, -0.06]
const EMBER_AT: Vec3 = [ASHTRAY_AT[0] + 0.06, ASHTRAY_AT[1] + 0.045, ASHTRAY_AT[2] + 0.03]

export function buildScene(anim: BarState, frame: Frame): Mesh[] {
  const screen = translate(
    rotateY(
      translate(
        rotateX(
          quad(
            [-0.23, -0.15, 0],
            [0.23, -0.15, 0],
            [0.23, 0.15, 0],
            [-0.23, 0.15, 0],
            screenMaterial(anim),
          ),
          -0.2,
        ),
        [0, 1.22, 0.2],
      ),
      0.28,
    ),
    [-1.15, 0, -3.35],
  )
  return [staticRoom(), ashtray(ASHTRAY_AT, anim), screen, smoke(EMBER_AT, anim, frame)]
}

/** Used by the renderer and by the tests that check the room holds together. */
export const SCENE = { ROOM, TABLE, ASHTRAY_AT, EMBER_AT } as const
