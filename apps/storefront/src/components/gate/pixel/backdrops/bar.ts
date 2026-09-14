/**
 * The bar: an hour before closing, one lamp over one table.
 *
 * This file is the room's clock, camera and light; its geometry is next door
 * in `bar-room.ts`. The camera sits at the near edge of the table, a little
 * above it, looking across at the back of the room, and it barely moves: a few
 * centimetres of drift over the whole loop. That is deliberate. The picture is
 * meant to read as a still photograph of a room, and what the drift is for is
 * to let the perspective work — the bottles turn a degree or two against the
 * arcade behind them, and the eye believes the depth.
 */

import type { Backdrop, BackdropState, CameraPose } from "../backdrop"
import type { Frame } from "../gfx/render"
import { LOOP_SECONDS, makePath, type PathKey, scheduled, wave, wrap } from "../loop"
import { tonesNamed } from "../palette"
import type { Vec3 } from "../vec"
import { buildScene } from "./bar-room"

/** The second `finish()` paints for reduced motion and the watchdog. */
export const STILL_SECONDS = 6.5

/** Where the eye and its aim sit when the drift is at rest, metres. */
export const BASE_EYE: Vec3 = [0, 1.4, 0.86]
export const BASE_TARGET: Vec3 = [0.02, 0.64, -1.6]

/** The lens, degrees. Wide enough to hold the table and the room behind it. */
export const FOV = 46

/**
 * Four keys, one slow ellipse. The x extremes fall at 0 and 14 s and the y
 * extremes between them, so no component turns round at the same moment as
 * another and the drift never reads as a beat.
 */
export const CAMERA_KEYS: readonly PathKey[] = [
  { t: 0, values: [0.045, 1.402, 0.872, 0.036, 0.64, -1.6] },
  { t: 7, values: [0, 1.391, 0.836, 0.02, 0.633, -1.6] },
  { t: 14, values: [-0.045, 1.402, 0.872, 0.004, 0.64, -1.6] },
  { t: 21, values: [0, 1.413, 0.892, 0.02, 0.648, -1.6] },
]

const path = makePath(CAMERA_KEYS)

export function cameraAt(seconds: number): CameraPose {
  const v = path(seconds)
  return {
    eye: [v[0] ?? 0, v[1] ?? 0, v[2] ?? 0],
    target: [v[3] ?? 0, v[4] ?? 0, v[5] ?? 0],
  }
}

/**
 * The same shot, framed for a narrow screen.
 *
 * A portrait frame at this lens sees barely a metre of the room across, which
 * would be one bottle and nothing else. So a centred layout — a phone, where
 * the menu sits across the middle — takes a step back and half a step up: the
 * whole table stays in view, the room behind it still reads, and the picture
 * becomes the taller composition that shape of frame wants.
 */
export function forLayout(pose: CameraPose, weight: number): CameraPose {
  if (weight <= 0) return pose
  return {
    eye: [pose.eye[0], pose.eye[1] + 0.42 * weight, pose.eye[2] + 1.3 * weight],
    target: [pose.target[0], pose.target[1] - 0.08 * weight, pose.target[2]],
  }
}

// ── what moves ──────────────────────────────────────────────────────────

/** Periods, seconds — each divides the loop. */
export const PERIODS = { ember: 7, smoke: 7 } as const

/** How many times a second the arcade screen redraws. */
export const SCREEN_FPS = 6
/** How many times a second the film grain is re-rolled. */
export const GRAIN_FPS = 4

/** Seconds at which the cigarette is drawn on: the ember flares. */
export const DRAWS: readonly number[] = [3.4, 17.8]

export interface BarState extends BackdropState {
  /** Second within the loop, 0 ≤ seconds < 28. */
  readonly seconds: number
  /** 0 ≤ phase < 1. */
  readonly phase: number
  /** Cigarette ember, 0 barely alive .. 1 drawn on. */
  readonly ember: number
  /** How much smoke there is, 0 .. 1 — it thickens just after a draw. */
  readonly smoke: number
  /** Travelling phase of the smoke's wander, radians. */
  readonly smokePhase: number
  /** Which frame the arcade is showing; integer, periodic. */
  readonly screenFrame: number
}

const TAU = Math.PI * 2

export function stateAt(seconds: number): BarState {
  const t = wrap(seconds)
  const drawn = scheduled(t, DRAWS, 0.5, 0.4, 1.6)
  return {
    seconds: t,
    phase: t / LOOP_SECONDS,
    ember: Math.min(1, 0.3 + 0.12 * wave(t, PERIODS.ember) + 0.62 * drawn),
    smoke: Math.min(1, 0.55 + 0.15 * wave(t, PERIODS.smoke, 1.1) + 0.4 * drawn),
    smokePhase: ((t % PERIODS.smoke) / PERIODS.smoke) * TAU,
    screenFrame: Math.floor(t * SCREEN_FPS),
    grainFrame: Math.floor(t * GRAIN_FPS),
  }
}

/**
 * The light: one lamp low over the table. It falls off with the square of the
 * distance, which is why the table is the brightest thing in the picture and
 * the far wall is nearly the ground colour.
 */
export const LIGHT = {
  direction: [0.3, 0.9, 0.32] as const,
  at: [0.05, 1.62, -0.25] as const,
  radius: 1.15,
}

/** What a material walks of its ramp under full light, unless it says otherwise. */
export const SPREAD = 1.35

/** What the dark at the back of the room takes off anything still lit there. */
export const FOG = { fogFrom: 3.4, fogTo: 9, fogSteps: 1.2 }

/** Iron and shadow, oak, panelling, glass and lamplight, paper, felt, the arcade's inks, the ember. */
export const TONES = tonesNamed(["d", "w", "r", "a", "c", "f", "s", "e"])

export const BAR: Backdrop<BarState> = {
  id: "bar",
  tones: TONES,
  fov: FOV,
  still: STILL_SECONDS,
  draw: { lights: [LIGHT], spread: SPREAD, ...FOG },
  // The bar's dark half is already on the left; it needs no help.
  edgeShade: 0,
  cameraAt,
  forLayout,
  stateAt,
  build: (state, frame: Frame) => buildScene(state, frame),
}
