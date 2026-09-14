/**
 * The painter's bedroom: the corner of a room at night.
 *
 * This file is the room's clock, camera and light; its geometry is next door
 * in `studio-room.ts`. The camera stands a little back from the working
 * corner, high enough to look down at the desk, and drifts a few centimetres
 * over the loop — the same almost-still shot the bar uses, for the same
 * reason: the picture should read as a photograph that happens to have depth.
 *
 * Two lights. A lamp hangs over the easel, warm and short-range, and it swings
 * a couple of degrees; because the light itself moves with it, the whole
 * corner's shading breathes. The window is the other, cold and wide and weak —
 * enough to lift the bed and the far wall off the ground colour and no more.
 * The hue is in the ramps, not the lights, so the things near the window are
 * painted in blues and the things under the lamp in browns.
 *
 * The frame's left is where the menu goes, so the composition puts the bed and
 * a bare wall there and the backdrop asks for a strong edge shade on top.
 */

import type { Backdrop, BackdropState, CameraPose } from "../backdrop"
import type { Frame } from "../gfx/render"
import { LOOP_SECONDS, makePath, type PathKey, wave, wrap } from "../loop"
import { tonesNamed } from "../palette"
import type { Vec3 } from "../vec"
import { BRUSH_KEYS, buildScene, CEILING, LAMP_AT } from "./studio-room"

/** The second `finish()` paints for reduced motion and the watchdog. */
export const STILL_SECONDS = 9.5

/** Where the eye and its aim sit when the drift is at rest, metres. */
export const BASE_EYE: Vec3 = [0.05, 1.46, 2.35]
export const BASE_TARGET: Vec3 = [0.84, 1.02, -1.5]

/** The lens, degrees. */
export const FOV = 48

export const CAMERA_KEYS: readonly PathKey[] = [
  { t: 0, values: [0.088, 1.462, 2.362, 0.856, 1.02, -1.5] },
  { t: 7, values: [0.05, 1.451, 2.326, 0.84, 1.013, -1.5] },
  { t: 14, values: [0.012, 1.462, 2.362, 0.824, 1.02, -1.5] },
  { t: 21, values: [0.05, 1.473, 2.382, 0.84, 1.027, -1.5] },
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
 * A portrait gate keeps its height and loses three quarters of its width, so
 * the lens sees barely twenty degrees across and the room has to be met from
 * further off — two metres back, which is out through where a fourth wall
 * would be. It also has to be met from *lower* in the picture: a step back
 * that keeps aiming down fills a tall frame with floorboards. So the aim
 * lifts, and swings back to the left, which is what keeps the foot of the bed
 * in shot beside the easel.
 */
export function forLayout(pose: CameraPose, weight: number): CameraPose {
  if (weight <= 0) return pose
  return {
    eye: [pose.eye[0] - 0.2 * weight, pose.eye[1] + 0.06 * weight, pose.eye[2] + 2.4 * weight],
    target: [
      pose.target[0] - 0.29 * weight,
      pose.target[1] + 0.34 * weight,
      pose.target[2] + 0.15 * weight,
    ],
  }
}

// ── what moves ──────────────────────────────────────────────────────────

/** Periods, seconds — each divides the loop. */
export const PERIODS = { swing: 14, leaves: 7, record: 1.75 } as const

/** How many times a second the film grain is re-rolled. */
export const GRAIN_FPS = 4

const TAU = Math.PI * 2
const brushPath = makePath(BRUSH_KEYS)

export interface StudioState extends BackdropState {
  /** Second within the loop, 0 ≤ seconds < 28. */
  readonly seconds: number
  /** 0 ≤ phase < 1. */
  readonly phase: number
  /** Where the brush is, world metres, and how hard it is against the canvas. */
  readonly brush: Vec3
  readonly contact: number
  /** The lamp's swing, radians. */
  readonly swing: number
  /** Where the lamp actually is once it has swung. */
  readonly lampAt: Vec3
  /** How far round the record has turned, radians. */
  readonly record: number
  /** A breath of movement in the leaves, −1 .. 1. */
  readonly leaves: number
}

export function stateAt(seconds: number): StudioState {
  const t = wrap(seconds)
  const b = brushPath(t)
  const swing = 0.045 * wave(t, PERIODS.swing)
  // The lamp hangs from the ceiling, so its swing is an arc, not a slide.
  const drop = CEILING - LAMP_AT[1]
  return {
    seconds: t,
    phase: t / LOOP_SECONDS,
    brush: [b[0] ?? 0, b[1] ?? 0, b[2] ?? 0],
    contact: Math.min(1, Math.max(0, b[3] ?? 0)),
    swing,
    lampAt: [
      LAMP_AT[0] + Math.sin(swing) * drop,
      CEILING - Math.cos(swing) * drop,
      LAMP_AT[2] + Math.sin(swing * 0.6) * drop * 0.4,
    ],
    record: ((t % PERIODS.record) / PERIODS.record) * TAU,
    leaves: wave(t, PERIODS.leaves),
    grainFrame: Math.floor(t * GRAIN_FPS),
  }
}

/** Cold, wide and weak: the city through the glass. */
export const WINDOW_LIGHT = {
  direction: [-0.16, 0.55, -0.82] as const,
  at: [0.39, 1.52, -3.0] as const,
  radius: 3.6,
  weight: 0.8,
}

/** The lamp over the easel, warm and short-range: the room's own light. */
const LAMP_LIGHT = { direction: [0.12, 0.94, 0.32] as const, radius: 1.35, weight: 2.4 }

/** What a material walks of its ramp under full light, unless it says otherwise. */
export const SPREAD = 1.3

/** What the dark at the back of the room takes off anything still lit there. */
export const FOG = { fogFrom: 3.2, fogTo: 8.5, fogSteps: 1 }

/**
 * Shadow, wood, the panelling reds the rug is woven from, terracotta and
 * lamplight, paper, leaves, paint, night, linen, plaster.
 */
export const TONES = tonesNamed(["d", "w", "r", "a", "c", "f", "s", "b", "l", "v"])

export const STUDIO: Backdrop<StudioState> = {
  id: "studio",
  tones: TONES,
  fov: FOV,
  still: STILL_SECONDS,
  draw: { lights: [{ ...LAMP_LIGHT, at: LAMP_AT }, WINDOW_LIGHT], spread: SPREAD, ...FOG },
  // The menu sits over the left quarter; the room gives way to it.
  edgeShade: 0.72,
  cameraAt,
  forLayout,
  stateAt,
  build: (state, frame: Frame) => buildScene(state, frame),
  lightsFor: (state) => ({
    lights: [{ ...LAMP_LIGHT, at: state.lampAt }, WINDOW_LIGHT],
    spread: SPREAD,
    ...FOG,
  }),
}
