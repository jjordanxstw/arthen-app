/**
 * The clothier's atelier: a fitting room at night, by candlelight.
 *
 * This file is the room's clock, camera and light; its geometry is next door
 * in `atelier-room.ts`. It differs from the other rooms in one thing: the
 * camera does not follow the clock. The menu sits *inside* the glass of a
 * cheval mirror the room draws, so the shot is solved from where the panel is
 * — the mirror is fixed in the room, and the eye stands wherever it must for
 * the glass to land exactly on the panel's pixels. That makes the camera
 * perfectly still, as it is in the old adventure games this is after; the
 * life is in the candles, the rain, the moth and the lightning.
 *
 * One hue. The room is stone, bone and near-black walnut; the only warmth is
 * where a flame touches something, and the ramps carry it — a candlelit face
 * of the dress form is painted in amber-tinted bone, not lit warm.
 */

import { fitHeight, solveFacing } from "../anchor"
import type { AnchoredCamera, Backdrop, BackdropState, CameraPose, PanelRect } from "../backdrop"
import type { Frame } from "../gfx/render"
import { LOOP_SECONDS, makePath, type PathKey, pulse, wave, wrap } from "../loop"
import { tonesNamed } from "../palette"
import type { Vec3 } from "../vec"
import {
  buildScene,
  CANDLE_AT,
  currentFit,
  glassCentre,
  MIRROR,
  MIRROR_NORMAL,
  NOMINAL_FIT,
  SCONCE_AT,
  setFit,
  WINDOW_AT,
} from "./atelier-room"

/** The second `finish()` paints for reduced motion and the watchdog. */
export const STILL_SECONDS = 6

/**
 * The lens, degrees. A wide gate stands well back from the glass and a narrow
 * one sees only the mirror at any depth, so a portrait frame takes a wider
 * lens: it stands closer, and what is behind the glass opens out around it.
 */
export const FOV = 40
export const FOV_PORTRAIT = 58

/** Glass beyond the panel on each side, as a share of the panel's width. */
export const GLASS_PAD = { x: 0.085, y: 0.055 } as const

/**
 * Stand the eye so the glass lands on the panel — the solve is in
 * `../anchor.ts`. The glass's width is fixed; its height follows the panel.
 */
export function anchor(panel: PanelRect): AnchoredCamera {
  const fov = panel.rows > panel.cols ? FOV_PORTRAIT : FOV
  const fit = setFit({ width: MIRROR.width, height: fitHeight(panel, GLASS_PAD, MIRROR.width) })
  return solveFacing({
    panel,
    fov,
    margin: GLASS_PAD,
    width: MIRROR.width,
    centre: glassCentre(fit),
    normal: MIRROR_NORMAL,
  })
}

/**
 * The shot when the panel cannot be measured: a desktop's, from memory. It
 * never changes over the loop — the whole point of this room is that the
 * picture holds still while things happen in it.
 */
const NOMINAL_CENTRE = glassCentre(NOMINAL_FIT)
export const BASE_EYE: Vec3 = [
  NOMINAL_CENTRE[0] + MIRROR_NORMAL[0] * 2.6,
  NOMINAL_CENTRE[1] + MIRROR_NORMAL[1] * 2.6,
  NOMINAL_CENTRE[2] + MIRROR_NORMAL[2] * 2.6,
]
export const BASE_TARGET: Vec3 = NOMINAL_CENTRE

export function cameraAt(_seconds: number): CameraPose {
  return { eye: BASE_EYE, target: BASE_TARGET }
}

/** A portrait frame is met from further off and a little higher, like the others. */
export function forLayout(pose: CameraPose, weight: number): CameraPose {
  if (weight <= 0) return pose
  return {
    eye: [pose.eye[0], pose.eye[1] + 0.08 * weight, pose.eye[2] + 0.9 * weight],
    target: pose.target,
  }
}

// ── what moves ──────────────────────────────────────────────────────────

/**
 * Periods, seconds — each divides the loop. The flames flicker on three
 * periods that are really 29, 47 and 71 cycles a loop, so the flicker never
 * visibly repeats and still closes at the seam.
 */
export const PERIODS = {
  flickerA: LOOP_SECONDS / 29,
  flickerB: LOOP_SECONDS / 47,
  flickerC: LOOP_SECONDS / 71,
  wing: LOOP_SECONDS / 224,
  curtain: 7,
  glint: 14,
} as const

/** When lightning fills the window: a double flash, then a single, per loop. */
export const BOLTS: readonly { at: number; hold: number; fall: number }[] = [
  { at: 9.4, hold: 0.06, fall: 0.35 },
  { at: 9.72, hold: 0.12, fall: 0.9 },
  { at: 22.2, hold: 0.1, fall: 1.1 },
]

/** How many times a second the film grain is re-rolled. */
export const GRAIN_FPS = 4

/**
 * Where the moth goes: a loose loop round the candle on the table, out to the
 * window's light and back, drawn to the candle stand by the mirror on the
 * way. The fourth number is how hard its wings beat there — slow while it
 * glides.
 */
export const MOTH_KEYS: readonly PathKey[] = [
  { t: 0, values: [CANDLE_AT[0] + 0.12, CANDLE_AT[1] + 0.22, CANDLE_AT[2] + 0.1, 1] },
  { t: 1.6, values: [CANDLE_AT[0] - 0.1, CANDLE_AT[1] + 0.3, CANDLE_AT[2] - 0.14, 1] },
  { t: 3.1, values: [CANDLE_AT[0] + 0.16, CANDLE_AT[1] + 0.14, CANDLE_AT[2] - 0.22, 1] },
  { t: 4.5, values: [CANDLE_AT[0] + 0.02, CANDLE_AT[1] + 0.36, CANDLE_AT[2] + 0.16, 1] },
  { t: 6, values: [CANDLE_AT[0] - 0.14, CANDLE_AT[1] + 0.18, CANDLE_AT[2] + 0.04, 1] },
  { t: 8.2, values: [CANDLE_AT[0] - 0.3, CANDLE_AT[1] + 0.55, CANDLE_AT[2] - 0.5, 0.5] },
  { t: 11, values: [WINDOW_AT[0] - 0.2, WINDOW_AT[1] - 0.1, WINDOW_AT[2] + 0.5, 0.4] },
  { t: 13, values: [WINDOW_AT[0] + 0.15, WINDOW_AT[1] + 0.25, WINDOW_AT[2] + 0.35, 0.6] },
  { t: 15, values: [WINDOW_AT[0] - 0.3, WINDOW_AT[1] + 0.05, WINDOW_AT[2] + 0.6, 0.4] },
  { t: 18, values: [SCONCE_AT[0] + 0.3, SCONCE_AT[1] + 0.25, SCONCE_AT[2] + 0.3, 0.7] },
  { t: 19.6, values: [SCONCE_AT[0] + 0.08, SCONCE_AT[1] + 0.32, SCONCE_AT[2] + 0.12, 1] },
  { t: 21, values: [SCONCE_AT[0] + 0.24, SCONCE_AT[1] + 0.12, SCONCE_AT[2] + 0.26, 1] },
  { t: 22.4, values: [SCONCE_AT[0] + 0.1, SCONCE_AT[1] + 0.4, SCONCE_AT[2] + 0.2, 0.8] },
  { t: 25, values: [CANDLE_AT[0] - 0.3, CANDLE_AT[1] + 0.5, CANDLE_AT[2] + 0.3, 0.5] },
  { t: 26.6, values: [CANDLE_AT[0] + 0.2, CANDLE_AT[1] + 0.3, CANDLE_AT[2] + 0.2, 0.9] },
]

const mothPath = makePath(MOTH_KEYS)

export interface AtelierState extends BackdropState {
  /** Second within the loop, 0 ≤ seconds < 28. */
  readonly seconds: number
  /** 0 ≤ phase < 1. */
  readonly phase: number
  /** The two flames' brightness, 0..1 — the table candle and the stand's. */
  readonly flame: number
  readonly sconce: number
  /** Lightning at the window, 0..1. */
  readonly bolt: number
  /** Where the moth is, and its wings' beat, −1..1. */
  readonly moth: Vec3
  readonly wing: number
  /** A breath of draught in the curtain and the muslin, −1..1. */
  readonly draught: number
  /** Where the glint is across the glass, 0..1 — off the glass either side. */
  readonly glint: number
}

/** A flame's flicker: mostly steady, with a nervous edge. */
function flicker(t: number, phase: number): number {
  return (
    0.82 +
    0.08 * wave(t, PERIODS.flickerA, phase) +
    0.06 * wave(t, PERIODS.flickerB, phase * 1.7) +
    0.04 * wave(t, PERIODS.flickerC, phase * 0.4)
  )
}

export function stateAt(seconds: number): AtelierState {
  const t = wrap(seconds)
  const m = mothPath(t)
  const beat = Math.min(1, Math.max(0.2, m[3] ?? 1))
  let bolt = 0
  for (const b of BOLTS) bolt = Math.max(bolt, pulse(t, b.at, 0.04, b.hold, b.fall))
  return {
    seconds: t,
    phase: t / LOOP_SECONDS,
    flame: flicker(t, 0),
    sconce: flicker(t, 2.1),
    bolt,
    moth: [m[0] ?? 0, m[1] ?? 0, m[2] ?? 0],
    // The beat's *depth* follows the path, never its period: a period that
    // changed with the path would jump the phase every frame.
    wing: beat * wave(t, PERIODS.wing),
    draught: wave(t, PERIODS.curtain),
    glint: (t % PERIODS.glint) / PERIODS.glint,
    grainFrame: Math.floor(t * GRAIN_FPS),
  }
}

// ── light ───────────────────────────────────────────────────────────────

/** The candle on the cutting table: warm, low, close. */
const CANDLE_LIGHT = {
  direction: [0.42, 0.72, 0.55] as const,
  at: [CANDLE_AT[0], CANDLE_AT[1] + 0.02, CANDLE_AT[2]] as const,
  radius: 0.85,
}

/** The candle stand beside the mirror: what lights the frame and the form. */
const SCONCE_LIGHT = {
  direction: [-0.3, 0.6, 0.74] as const,
  at: [SCONCE_AT[0], SCONCE_AT[1] + 0.02, SCONCE_AT[2]] as const,
  radius: 1.0,
}

/**
 * The window: nothing much on an ordinary night, then everything for a
 * quarter of a second. Wide, so the flash reaches the whole room; aimed a
 * little toward the lens, so what faces us lights up too, the way a flash
 * bounces round a room.
 */
export const WINDOW_LIGHT = {
  direction: [-0.28, 0.5, 0.82] as const,
  at: WINDOW_AT,
  radius: 4.2,
}

/** What a material walks of its ramp under full light, unless it says otherwise. */
export const SPREAD = 1.25

/** What the dark at the back of the room takes off anything still lit there. */
export const FOG = { fogFrom: 2.6, fogTo: 7.0, fogSteps: 1.6 }

function lightsFor(state: AtelierState) {
  return {
    lights: [
      { ...CANDLE_LIGHT, weight: 2.0 * state.flame },
      { ...SCONCE_LIGHT, weight: 1.5 * state.sconce },
      { ...WINDOW_LIGHT, weight: 0.1 + 3.4 * state.bolt },
    ],
    spread: SPREAD,
    ...FOG,
  }
}

/** Shadow and iron, stone, walnut, bone and linen, and the candles' amber and ember. */
export const TONES = tonesNamed(["d", "g", "n", "c", "l", "a", "e"])

export const ATELIER: Backdrop<AtelierState> = {
  id: "atelier",
  tones: TONES,
  fov: FOV,
  still: STILL_SECONDS,
  draw: lightsFor(stateAt(STILL_SECONDS)),
  // The mirror's glass is the dark under the menu; no extra shadow is wanted.
  edgeShade: 0,
  cameraAt,
  forLayout,
  anchor,
  stateAt,
  build: (state, frame: Frame) => buildScene(state, frame),
  lightsFor,
}

export { currentFit }
