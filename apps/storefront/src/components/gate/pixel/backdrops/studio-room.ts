/**
 * The painter's bedroom, as geometry.
 *
 * The camera looks into the corner where two walls meet. The bed runs off to
 * the left into the dark the menu sits over; the working corner is on the
 * right — an easel under a hanging lamp, a desk with a palette and brushes,
 * a window with rain on it, album covers on the wall, plants, a record
 * turning. A brush paints the canvas on its own and floats down to the palette
 * when it needs more colour.
 *
 * World space: x right, y up with the floor at 0, z toward the viewer. The
 * static half of the room is built once and kept; only the brush, the lamp,
 * the rain, the record and the leaves are rebuilt per frame.
 *
 * The clock, the camera and the lights that go with this room are its
 * neighbour, `studio.ts`; this file is only its shape.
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
  translate,
  tube,
  type Vec3,
} from "../gfx/mesh"
import type { Frame, Material } from "../gfx/render"
import type { PathKey } from "../loop"
import { hash2, range } from "../rng"
import type { StudioState } from "./studio"

// ── materials ───────────────────────────────────────────────────────────

const WALL: Material = { ramp: ["v0", "v1", "v2", "v3", "v4"], ambient: 0.13, spread: 1.5 }
const FLOOR_BOARD: Material = {
  ramp: ["w0", "w1", "w2", "w3", "w4", "w5"],
  ambient: 0.04,
  spread: 0.5,
  // Boards running away from the lens, with the join between them darker.
  texture: (u, _v) => (Math.abs(((u * 4.2) % 1) - 0.5) > 0.45 ? -1.2 : 0),
}
const OAK: Material = { ramp: ["w1", "w2", "w3", "w4", "w5", "w6"], ambient: 0.14, spread: 0.55 }
const DARK_WOOD: Material = { ramp: ["w0", "w1", "w2", "w3"], ambient: 0.18, spread: 0.7 }
const IRON: Material = { ramp: ["d0", "d1", "d2", "d3", "d4"], ambient: 0.2, spread: 0.75 }
const LINEN: Material = { ramp: ["l0", "l1", "l2", "l3", "l4", "l5"], ambient: 0.18, spread: 0.66 }
const COOL_LINEN: Material = {
  ramp: ["b0", "b1", "b2", "l1", "l2", "l3"],
  ambient: 0.11,
  spread: 0.58,
}
const PAPER: Material = { ramp: ["c0", "c1", "c2", "c3", "c4", "c5"], ambient: 0.2, spread: 0.65 }
const LEAF: Material = {
  ramp: ["f0", "f1", "f2", "f3", "f4"],
  ambient: 0.24,
  spread: 0.8,
  doubleSided: true,
  // A pointed oval, so a leaf is a quad the material has cut a shape out of.
  cutout: (u, v) => Math.abs(u - 0.5) > 0.5 * Math.sin(Math.PI * v) * 0.94,
}
const CANVAS_BACK: Material = {
  ramp: ["w0", "w1", "l0", "l1", "l2"],
  ambient: 0.16,
  spread: 0.6,
  // Bars round the edge and one across the middle; linen between them.
  texture: (u, v) => {
    const edge = Math.min(u, 1 - u, v, 1 - v)
    if (edge < 0.075 || Math.abs(v - 0.5) < 0.045) return -1.8
    return 1.2
  },
}
const TERRACOTTA: Material = { ramp: ["a0", "a1", "a2", "a3", "a4"], ambient: 0.2, spread: 0.7 }
const LAMP_SHADE: Material = { ramp: ["d1", "d2", "d3", "d4"], ambient: 0.3, spread: 0.5 }
const LAMP_GLOW: Material = { ramp: ["a3", "a4", "a5"], emissive: true }
const GLASS: Material = {
  ramp: ["b1", "b2", "b3"],
  ambient: 0.55,
  spread: 0.5,
  stipple: 0.4,
  doubleSided: true,
}

/** The city beyond the glass: nothing readable, only lit windows a long way off. */
const CITY: Material = {
  ramp: ["b0", "b1", "b2", "b3", "a3", "a5", "c4"],
  emissive: true,
  paint: (u, v) => {
    if (v > 0.62) return v > 0.86 ? 0 : 1 // sky, and the haze under it
    const col = Math.floor(u * 26)
    const row = Math.floor(v * 22)
    const block = Math.floor(u * 5)
    // Rooflines: each block of the far side stops at its own height.
    const roof = 0.2 + 0.26 * hash2(block, 3)
    if (v > roof) return 1
    if (row % 3 === 0 || col % 3 === 0) return 2
    const lit = hash2(col, row + block * 31)
    if (lit > 0.93) return 5
    if (lit > 0.84) return 4
    return 3
  },
}

// ── the room ────────────────────────────────────────────────────────────

const ROOM = { left: -3.4, right: 2.5, back: -3.0, front: 2.9, ceiling: 2.55 } as const

/** How high the lamp hangs from. */
export const CEILING = ROOM.ceiling
const WINDOW = { x0: -0.24, x1: 1.02, y0: 0.98, y1: 2.06, frame: 0.06 } as const

/** Where the lamp hangs when it is not swinging. */
export const LAMP_AT: Vec3 = [1.46, 1.82, -1.16]

function walls(): Mesh {
  const floor = plane([ROOM.left, ROOM.back], [ROOM.right, ROOM.front], 0, [9, 9], FLOOR_BOARD)
  // The back wall is four pieces, because the window is a hole in it.
  const back = (x0: number, y0: number, x1: number, y1: number) =>
    gridQuad(
      [x0, y0, ROOM.back],
      [x1, y0, ROOM.back],
      [x1, y1, ROOM.back],
      [x0, y1, ROOM.back],
      [Math.max(1, Math.round((x1 - x0) * 2.6)), Math.max(1, Math.round((y1 - y0) * 2.6))],
      WALL,
    )
  const backWall = merge(
    back(ROOM.left, 0, WINDOW.x0, ROOM.ceiling),
    back(WINDOW.x1, 0, ROOM.right, ROOM.ceiling),
    back(WINDOW.x0, 0, WINDOW.x1, WINDOW.y0),
    back(WINDOW.x0, WINDOW.y1, WINDOW.x1, ROOM.ceiling),
  )
  const rightWall = gridQuad(
    [ROOM.right, 0, ROOM.back],
    [ROOM.right, 0, ROOM.front],
    [ROOM.right, ROOM.ceiling, ROOM.front],
    [ROOM.right, ROOM.ceiling, ROOM.back],
    [10, 6],
    WALL,
  )
  const skirting = merge(
    box([ROOM.left, 0, ROOM.back], [ROOM.right, 0.1, ROOM.back + 0.04], DARK_WOOD),
    box([ROOM.right - 0.04, 0, ROOM.back], [ROOM.right, 0.1, ROOM.front], DARK_WOOD),
  )
  const ceiling = plane([ROOM.left, ROOM.back], [ROOM.right, ROOM.front], ROOM.ceiling, [4, 4], {
    ...WALL,
    ambient: 0.3,
    spread: 0.5,
    doubleSided: true,
  })
  return merge(floor, backWall, rightWall, ceiling, skirting)
}

/** The window: a frame, a pane, and the city a long way behind it. */
function window(): Mesh {
  const { x0, x1, y0, y1, frame } = WINDOW
  const city = quad(
    [x0, y0, ROOM.back - 0.35],
    [x1, y0, ROOM.back - 0.35],
    [x1, y1, ROOM.back - 0.35],
    [x0, y1, ROOM.back - 0.35],
    CITY,
  )
  const pane = quad(
    [x0, y0, ROOM.back - 0.01],
    [x1, y0, ROOM.back - 0.01],
    [x1, y1, ROOM.back - 0.01],
    [x0, y1, ROOM.back - 0.01],
    GLASS,
  )
  const mullion = (a: number, b: number, c: number, d: number) =>
    box([a, b, ROOM.back - 0.03], [c, d, ROOM.back + 0.03], DARK_WOOD)
  const sill = box([x0 - 0.1, y0 - 0.09, ROOM.back], [x1 + 0.1, y0, ROOM.back + 0.16], OAK)
  return merge(
    city,
    pane,
    mullion(x0 - 0.04, y0, x0 + frame, y1),
    mullion(x1 - frame, y0, x1 + 0.04, y1),
    mullion(x0, y1 - frame, x1, y1 + 0.04),
    mullion(x0, y0, x1, y0 + frame),
    mullion((x0 + x1) / 2 - 0.025, y0, (x0 + x1) / 2 + 0.025, y1),
    sill,
  )
}

/** Rain on the outside of the glass: streaks, and drops that bead and run. */
function rain(state: StudioState): Mesh {
  const z = ROOM.back - 0.04
  const parts: Mesh[] = []
  const drop: Material = { ramp: ["b4", "b5", "b6"], ambient: 0.72, spread: 0.6, doubleSided: true }
  const streak: Material = { ...drop, ramp: ["b3", "b4", "b5"], stipple: 0.55 }
  for (let i = 0; i < 34; i++) {
    // A whole number of falls per loop is what makes the rain seamless.
    const falls = 3 + Math.floor(hash2(i, 1) * 3)
    const u = (state.phase * falls + hash2(i, 2)) % 1
    const x = range(i, 3, WINDOW.x0 + 0.05, WINDOW.x1 - 0.05)
    const top = WINDOW.y1 - 0.04
    const y = top - u * (WINDOW.y1 - WINDOW.y0 - 0.08)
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
  // Beads that sit still until their turn to run.
  for (let i = 0; i < 24; i++) {
    const x = range(i, 11, WINDOW.x0 + 0.04, WINDOW.x1 - 0.04)
    const y = range(i, 12, WINDOW.y0 + 0.05, WINDOW.y1 - 0.05)
    const r = range(i, 13, 0.006, 0.013)
    parts.push(
      quad([x - r, y - r, z], [x + r, y - r, z], [x + r, y + r, z], [x - r, y + r, z], drop),
    )
  }
  return merge(...parts)
}

// ── the bed ─────────────────────────────────────────────────────────────

const BED = { x0: -3.2, x1: -0.55, z0: -2.75, z1: -0.35, top: 0.52 } as const

function bed(): Mesh {
  const frame = box([BED.x0, 0.12, BED.z0], [BED.x1, BED.top - 0.08, BED.z1], DARK_WOOD)
  const legs = merge(
    box([BED.x0, 0, BED.z1 - 0.12], [BED.x0 + 0.12, 0.14, BED.z1], DARK_WOOD),
    box([BED.x1 - 0.12, 0, BED.z1 - 0.12], [BED.x1, 0.14, BED.z1], DARK_WOOD),
  )
  const head = merge(
    box([BED.x0, BED.top - 0.08, BED.z0], [BED.x1, 0.98, BED.z0 + 0.07], DARK_WOOD),
    box([BED.x0, 0.98, BED.z0 - 0.01], [BED.x1, 1.03, BED.z0 + 0.08], OAK),
  )
  // The duvet, cut into patches so the window's light can fall across it, and
  // rumpled by a standing wave rather than modelled fold by fold.
  // Rumpled by a standing wave rather than modelled fold by fold: the plane
  // is cut into patches and then pushed about, so the shading follows the
  // shape instead of being painted on top of a flat sheet.
  const duvet = mapPoints(
    plane(
      [BED.x0 + 0.04, BED.z0 + 0.1],
      [BED.x1 - 0.04, BED.z1 + 0.1],
      BED.top + 0.1,
      [13, 10],
      COOL_LINEN,
    ),
    // The folds never dip below the frame they are lying on.
    ([x, y, z]) => [
      x,
      Math.max(
        BED.top - 0.03,
        y +
          0.07 * Math.sin(x * 2.6 + 0.4) * Math.cos(z * 3.1) +
          0.04 * Math.sin(x * 5.9 + z * 2.6) +
          0.025 * Math.cos(z * 6.1 + x * 1.4) -
          0.04 * Math.max(0, Math.sin((x - BED.x0) * 1.1)),
      ),
      z,
    ],
  )
  const pillows = merge(
    translate(box([-0.34, 0, -0.16], [0.34, 0.12, 0.16], LINEN), [-2.5, BED.top, BED.z0 + 0.32]),
    translate(box([-0.32, 0, -0.15], [0.32, 0.11, 0.15], LINEN), [-1.7, BED.top, BED.z0 + 0.3]),
  )
  const book = translate(rotateY(box([-0.09, 0, -0.13], [0.09, 0.022, 0.13], PAPER), 0.5), [
    -1.15,
    BED.top + 0.02,
    -1.3,
  ])
  return merge(frame, legs, head, duvet, pillows, book)
}

// ── the working corner ──────────────────────────────────────────────────

/** The canvas plane: everything the brush does is measured against this. */
export const CANVAS = { cx: 1.46, cy: 1.3, z: -1.62, w: 0.54, h: 0.66 } as const

/** The palette on the desk, where the brush goes for more colour. */
export const PALETTE_AT: Vec3 = [1.94, 0.79, -0.86]

const PAINTING: Material = {
  ramp: ["d0", "v0", "b0", "b1", "v2", "l0", "a1", "a2", "l3", "c3"],
  emissive: false,
  ambient: 0.13,
  spread: 0.66,
  // Not a picture of anything, and deliberately not a bright one: a dark
  // ground with one warm shape worked up out of it, the raw primer still
  // showing at the edges. A canvas is the only lit thing at eye level here,
  // so if it were saturated it would be the whole picture.
  texture: (u, v) => {
    if (Math.min(u, 1 - u, v, 1 - v) < 0.055) return 2.4 // primer the paint never reached
    if (v < 0.24) return -1.5 // the ground, laid in first and darkest
    const heart = Math.hypot((u - 0.44) * 1.4, v - 0.58)
    if (heart < 0.15) return 3
    if (heart < 0.26) return 1.8
    const drag = Math.sin(u * 7.3 - v * 4.1)
    if (drag > 0.88) return 1
    if (drag < -0.9) return -1.1
    return 0
  },
}

/** A dust sheet under the easel, and a rug beside the bed. */
function floorCloth(): Mesh {
  const cloth = plane([0.72, -2.24], [2.34, -0.5], 0.004, [7, 7], {
    ramp: ["d0", "d1", "v1", "l0", "l1"],
    ambient: 0.12,
    spread: 0.52,
    // Spattered, and creased where it has been dragged about.
    texture: (u, v) => {
      const spot = hash2(Math.floor(u * 13), Math.floor(v * 13))
      if (spot > 0.965) return 2.6
      if (spot > 0.93) return 1.4
      return Math.sin(u * 9.1 + v * 4.3) > 0.72 ? -0.9 : 0
    },
  })
  const rug = plane([-2.6, -1.05], [-0.42, 1.35], 0.006, [6, 6], {
    ramp: ["d0", "d1", "r1", "r2", "r3"],
    ambient: 0.12,
    spread: 0.5,
    // A worn border and a woven middle, at the size a rug reads from a bed.
    texture: (u, v) => {
      const edge = Math.min(u, 1 - u, v, 1 - v)
      if (edge < 0.05) return -1.2
      if (edge < 0.1) return 1.3
      return Math.abs(((u * 7) % 1) - 0.5) + Math.abs(((v * 7) % 1) - 0.5) > 0.72 ? 0.7 : -0.3
    },
  })
  // Two finished canvases stacked face-in against the wall, as they always are.
  const leaning = (x: number, w: number, h: number, lean: number) =>
    translate(rotateZ(box([-w / 2, 0, -0.018], [w / 2, h, 0.018], CANVAS_BACK), lean), [
      x,
      0.01,
      ROOM.back + 0.15,
    ])
  return merge(cloth, rug, leaning(0.46, 0.4, 0.5, 0.09), leaning(0.66, 0.32, 0.62, 0.13))
}

function easel(): Mesh {
  const leg = (x: number, z: number, lean: number) =>
    translate(rotateZ(box([-0.022, 0, -0.022], [0.022, 1.5, 0.022], OAK), lean), [x, 0, z])
  const canvasBack = box(
    [CANVAS.cx - CANVAS.w / 2, CANVAS.cy - CANVAS.h / 2, CANVAS.z],
    [CANVAS.cx + CANVAS.w / 2, CANVAS.cy + CANVAS.h / 2, CANVAS.z + 0.035],
    PAPER,
  )
  const face = quad(
    [CANVAS.cx - CANVAS.w / 2, CANVAS.cy - CANVAS.h / 2, CANVAS.z + 0.036],
    [CANVAS.cx + CANVAS.w / 2, CANVAS.cy - CANVAS.h / 2, CANVAS.z + 0.036],
    [CANVAS.cx + CANVAS.w / 2, CANVAS.cy + CANVAS.h / 2, CANVAS.z + 0.036],
    [CANVAS.cx - CANVAS.w / 2, CANVAS.cy + CANVAS.h / 2, CANVAS.z + 0.036],
    PAINTING,
  )
  const tray = box(
    [CANVAS.cx - CANVAS.w / 2 - 0.05, CANVAS.cy - CANVAS.h / 2 - 0.06, CANVAS.z - 0.02],
    [CANVAS.cx + CANVAS.w / 2 + 0.05, CANVAS.cy - CANVAS.h / 2, CANVAS.z + 0.1],
    OAK,
  )
  const rag = translate(rotateZ(box([-0.055, -0.19, -0.03], [0.055, 0.02, 0.03], LINEN), 0.22), [
    CANVAS.cx - 0.28,
    0.86,
    CANVAS.z + 0.03,
  ])
  return merge(
    leg(CANVAS.cx - 0.28, CANVAS.z + 0.02, 0.075),
    leg(CANVAS.cx + 0.28, CANVAS.z + 0.02, -0.075),
    leg(CANVAS.cx, CANVAS.z - 0.36, 0),
    canvasBack,
    face,
    tray,
    rag,
  )
}

function desk(state: StudioState): Mesh {
  const top = box([1.68, 0.74, -1.5], [2.46, 0.78, -0.45], OAK)
  const legs = merge(
    box([1.71, 0, -1.47], [1.79, 0.74, -1.39], DARK_WOOD),
    box([2.36, 0, -1.47], [2.44, 0.74, -1.39], DARK_WOOD),
    box([1.71, 0, -0.56], [1.79, 0.74, -0.48], DARK_WOOD),
  )
  // The palette: a board with wells of colour round its edge.
  const board = translate(box([-0.17, 0, -0.12], [0.17, 0.016, 0.12], OAK), [
    PALETTE_AT[0],
    PALETTE_AT[1] - 0.016,
    PALETTE_AT[2],
  ])
  const wells: Mesh[] = []
  const inks = ["s4", "s5", "b4", "f3", "a5", "c5", "s3", "b2"] as const
  for (let i = 0; i < inks.length; i++) {
    const angle = (i / inks.length) * Math.PI * 2
    wells.push(
      translate(
        cylinder(0.021, 0, 0.006, 6, {
          ramp: [inks[i] ?? "c5", inks[i] ?? "c5"],
          ambient: 0.55,
          spread: 0.6,
        }),
        [
          PALETTE_AT[0] + Math.cos(angle) * 0.115,
          PALETTE_AT[1],
          PALETTE_AT[2] + Math.sin(angle) * 0.075,
        ],
      ),
    )
  }
  // A jar of brushes, a jar of water, two squeezed tubes.
  const jar = translate(
    tube(
      [
        { y: 0, radius: 0.045 },
        { y: 0.13, radius: 0.05 },
      ],
      8,
      { ...GLASS, stipple: 0.55 },
      { capTop: false },
    ),
    [1.84, 0.78, -1.28],
  )
  const stickUp = (x: number, z: number, h: number, lean: number, m: Material) =>
    translate(rotateZ(cylinder(0.006, 0, h, 5, m), lean), [x, 0.8, z])
  const brushesInJar = merge(
    stickUp(1.84, -1.28, 0.22, 0.12, DARK_WOOD),
    stickUp(1.865, -1.3, 0.26, -0.08, OAK),
    stickUp(1.82, -1.26, 0.2, 0.2, DARK_WOOD),
  )
  const water = translate(
    merge(
      tube(
        [
          { y: 0, radius: 0.05 },
          { y: 0.11, radius: 0.052 },
        ],
        8,
        { ...GLASS, stipple: 0.55 },
        { capTop: false },
      ),
      cylinder(0.048, 0.01, 0.07, 8, { ramp: ["f0", "f1", "f2"], ambient: 0.45, spread: 0.5 }),
    ),
    [2.32, 0.78, -1.24],
  )
  const tubes = merge(
    translate(
      rotateY(
        cylinder(0.014, 0, 0.1, 6, { ramp: ["c2", "c3", "c4"], ambient: 0.4, spread: 0.6 }),
        0.6,
      ),
      [1.96, 0.79, -1.16],
    ),
    translate(
      rotateZ(
        rotateY(
          cylinder(0.013, 0, 0.09, 6, { ramp: ["s3", "s3", "s4"], ambient: 0.5, spread: 0.5 }),
          1.1,
        ),
        Math.PI / 2,
      ),
      [2.2, 0.79, -1.05],
    ),
  )
  const smallPlant = plant(0.16, 5, [2.34, 0.78, -0.6], state)
  return merge(top, legs, board, ...wells, jar, brushesInJar, water, tubes, smallPlant)
}

/** A pot with a fan of leaves, each a quad the leaf material cuts a shape from. */
function plant(size: number, leaves: number, at: Vec3, state: StudioState): Mesh {
  const pot = tube(
    [
      { y: 0, radius: size * 0.42 },
      { y: size * 0.5, radius: size * 0.55 },
    ],
    8,
    TERRACOTTA,
    { capTop: { ramp: ["w0", "w1", "w2"], ambient: 0.3, spread: 0.5 } },
  )
  const blades: Mesh[] = []
  for (let i = 0; i < leaves; i++) {
    const angle = (i / leaves) * Math.PI * 2 + 0.4
    const lean = 0.5 + 0.5 * hash2(i, 7) + 0.06 * state.leaves
    const length = size * (1.5 + hash2(i, 8))
    const width = size * 0.44
    const blade = quad(
      [-width / 2, 0, 0],
      [width / 2, 0, 0],
      [width / 2, length, 0],
      [-width / 2, length, 0],
      LEAF,
    )
    blades.push(translate(rotateY(rotateZ(blade, lean - 0.9), angle), [0, size * 0.45, 0]))
  }
  return translate(merge(pot, ...blades), at)
}

/** The lamp over the easel: a shade, its light, and the flex it hangs from. */
function lamp(state: StudioState): Mesh {
  const shade = tube(
    [
      { y: 0, radius: 0.165 },
      { y: 0.21, radius: 0.045 },
    ],
    10,
    LAMP_SHADE,
    { capTop: false, capBottom: LAMP_GLOW },
  )
  const bulb = translate(
    ball(0.042, 4, 7, { ramp: ["a5", "a6", "a7"], emissive: true }),
    [0, -0.03, 0],
  )
  const at = state.lampAt
  const flexLength = Math.hypot(at[0] - LAMP_AT[0], ROOM.ceiling - at[1] - 0.15, at[2] - LAMP_AT[2])
  const flex = translate(
    rotateZ(
      cylinder(0.006, 0, ROOM.ceiling - at[1] - 0.15 + flexLength * 0.05, 4, IRON),
      -state.swing,
    ),
    [0, 0.15, 0],
  )
  return translate(merge(bulb, shade, flex), at)
}

/** Album covers hung in a loose grid, each with its own sleeve. */
function covers(): Mesh {
  const parts: Mesh[] = []
  // Hung between the menu panel's right edge and the window, because on a wide
  // gate the panel is over the first quarter and the glass starts at the half.
  const layout: readonly (readonly [number, number, number])[] = [
    [-1.06, 1.86, 0.3],
    [-0.68, 1.8, 0.26],
    [-1.1, 1.46, 0.26],
    [-0.74, 1.4, 0.3],
    [-0.42, 1.68, 0.22],
  ]
  layout.forEach(([x, y, size], index) => {
    const sleeve: Material = {
      ramp: ["v1", "d1", "b2", "b4", "a3", "a5", "f3", "s3", "s4", "c4", "c6"],
      ambient: 0.32,
      spread: 0.8,
      paint: (u, v) => {
        const seed = index * 17
        const kind = Math.floor(hash2(seed, 1) * 4)
        const edge = u < 0.05 || u > 0.95 || v < 0.05 || v > 0.95
        if (edge) return 1
        if (kind === 0) {
          // A disc.
          const d = Math.hypot(u - 0.5, v - 0.52)
          return d < 0.13 ? 9 : d < 0.3 ? 3 + Math.floor(hash2(seed, 2) * 5) : 2
        }
        if (kind === 1) {
          // Bands.
          return 2 + Math.floor((v * 5) % 5)
        }
        if (kind === 2) {
          // A diagonal split with a mark in one half.
          return u + v > 1 ? 4 + Math.floor(hash2(seed, 3) * 3) : 1
        }
        // A face-sized blob, out of focus.
        const d = Math.hypot((u - 0.5) * 1.4, v - 0.55)
        return d < 0.26 ? 8 : d < 0.4 ? 5 : 2
      },
    }
    const half = size / 2
    parts.push(
      box(
        [x - half - 0.012, y - half - 0.012, ROOM.back],
        [x + half + 0.012, y + half + 0.012, ROOM.back + 0.018],
        DARK_WOOD,
      ),
      quad(
        [x - half, y - half, ROOM.back + 0.019],
        [x + half, y - half, ROOM.back + 0.019],
        [x + half, y + half, ROOM.back + 0.019],
        [x - half, y + half, ROOM.back + 0.019],
        sleeve,
      ),
    )
  })
  return merge(...parts)
}

/** A record deck on a crate at the foot of the bed, its record turning. */
function turntable(state: StudioState): Mesh {
  const at: Vec3 = [-0.2, 0, -2.66]
  const crate = merge(
    box([-0.3, 0, -0.26], [0.3, 0.62, 0.26], DARK_WOOD),
    box([-0.31, 0.58, -0.27], [0.31, 0.62, 0.27], OAK),
    box([-0.26, 0.16, 0.26], [0.26, 0.34, 0.28], OAK),
    box([-0.26, 0.38, 0.26], [0.26, 0.54, 0.28], OAK),
  )
  const deck = box([-0.24, 0.62, -0.18], [0.24, 0.67, 0.18], IRON)
  const disc = translate(
    rotateY(
      merge(
        cylinder(0.16, 0, 0.006, 12, { ramp: ["d0", "d1", "d2"], ambient: 0.34, spread: 0.7 }),
        cylinder(0.055, 0.006, 0.008, 10, { ramp: ["a3", "a4", "a5"], ambient: 0.5, spread: 0.6 }),
        // One mark on the label, so the turn is visible.
        translate(
          box([-0.008, 0, -0.03], [0.008, 0.002, 0.03], { ramp: ["d0", "d1"], ambient: 0.6 }),
          [0, 0.008, 0.024],
        ),
      ),
      state.record,
    ),
    [0, 0.67, 0],
  )
  const arm = translate(
    rotateY(box([-0.008, 0, -0.11], [0.008, 0.012, 0.11], IRON), -0.5),
    [0.18, 0.7, 0.09],
  )
  return translate(merge(crate, deck, disc, arm), at)
}

// ── the brush ───────────────────────────────────────────────────────────

/**
 * Where the brush goes, over the loop: three strokes across the canvas, a
 * drift down to the palette, a dip, and back up. The fourth number is how
 * hard it is against the canvas, which drives both its lean and the wet mark
 * it leaves under the tip.
 */
export const BRUSH_KEYS: readonly PathKey[] = [
  { t: 0, values: [1.28, 1.52, -1.55, 1] },
  { t: 2.2, values: [1.64, 1.45, -1.55, 1] },
  { t: 3.6, values: [1.32, 1.4, -1.47, 0] },
  { t: 5.6, values: [1.31, 1.32, -1.55, 1] },
  { t: 7.8, values: [1.62, 1.22, -1.55, 1] },
  { t: 9.4, values: [1.44, 1.16, -1.47, 0] },
  { t: 11.4, values: [1.27, 1.08, -1.55, 1] },
  { t: 13.4, values: [1.59, 1.12, -1.55, 1] },
  { t: 15, values: [1.72, 1.0, -1.4, 0] },
  { t: 17, values: [1.88, 0.96, -1.04, 0] },
  { t: 18.8, values: [1.94, 0.84, -0.86, 0] },
  { t: 20.4, values: [1.9, 1.0, -0.94, 0] },
  { t: 22.6, values: [1.8, 1.2, -1.3, 0] },
  { t: 25, values: [1.42, 1.46, -1.5, 0] },
  { t: 26.6, values: [1.29, 1.51, -1.55, 0.6] },
]

const BRISTLE: Material = { ramp: ["w0", "w1", "w2", "w3"], ambient: 0.4, spread: 0.7 }
const FERRULE: Material = { ramp: ["c2", "c3", "c5", "c6"], ambient: 0.5, spread: 0.9 }
const HANDLE: Material = { ramp: ["w1", "w2", "w4", "w6"], ambient: 0.4, spread: 0.9 }

function brush(state: StudioState): Mesh {
  // Built pointing down from its tip at the origin, then leaned and placed.
  const tip = tube(
    [
      { y: 0, radius: 0.003 },
      { y: 0.03, radius: 0.013 },
      { y: 0.052, radius: 0.009 },
    ],
    6,
    BRISTLE,
    { capTop: false },
  )
  const ferrule = cylinder(0.011, 0.05, 0.082, 6, FERRULE)
  const handle = tube(
    [
      { y: 0.078, radius: 0.0105 },
      { y: 0.2, radius: 0.0125 },
      { y: 0.3, radius: 0.006 },
    ],
    6,
    HANDLE,
  )
  const lean = 0.62 - 0.14 * state.contact
  return translate(rotateZ(rotateX(merge(tip, ferrule, handle), 0.32), -lean), state.brush)
}

/** The wet mark under the tip: bright while it is touching, gone once it lifts. */
function wetMark(state: StudioState): Mesh {
  if (state.contact <= 0.05) return { points: [], tris: [] }
  const r = 0.035 * state.contact
  const x = state.brush[0]
  const y = state.brush[1] - 0.01
  const z = CANVAS.z + 0.038
  return quad([x - r, y - r, z], [x + r, y - r, z], [x + r, y + r, z], [x - r, y + r, z], {
    ramp: ["c3", "c4", "c6"],
    emissive: true,
    cutout: (u, v) => Math.hypot(u - 0.5, v - 0.5) > 0.5,
    stipple: 0.55 + 0.4 * state.contact,
  })
}

// ── assembly ────────────────────────────────────────────────────────────

let cached: Mesh | null = null

/** Everything that never changes, built once. */
function staticRoom(): Mesh {
  if (cached) return cached
  cached = merge(walls(), window(), bed(), covers(), floorCloth(), easel())
  return cached
}

export function buildScene(state: StudioState, _frame: Frame): Mesh[] {
  return [
    staticRoom(),
    desk(state),
    plant(0.32, 7, [1.16, 0, -2.62], state),
    turntable(state),
    lamp(state),
    rain(state),
    brush(state),
    wetMark(state),
  ]
}

/** Used by the tests that check the room holds together. */
export const SCENE = { ROOM, WINDOW, BED, CANVAS, PALETTE_AT, LAMP_AT } as const
